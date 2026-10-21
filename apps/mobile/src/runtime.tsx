import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Text, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import {
  QueryClient,
  focusManager,
  onlineManager,
  useQueryClient,
} from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import {
  ApiError,
  createApiClient,
  type ApiClient,
} from "@peregrine/api-client";
import { sessionSchema, type MobileSession } from "@peregrine/types/mobile";
import { accountStorage } from "./cache-storage";
import {
  CACHE_MAX_AGE,
  cacheKey,
  canReadCache,
  validSession,
} from "./session-policy";
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:3000";
if (!__DEV__ && !API_URL.startsWith("https://"))
  throw new Error("A production HTTPS EXPO_PUBLIC_API_URL is required.");
type Auth = {
  session: MobileSession | null;
  ready: boolean;
  online: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  expire: () => Promise<void>;
};
const AuthContext = createContext<Auth | null>(null);
const DataContext = createContext<{
  api: ApiClient;
  workspaceId: string;
  teamId: string;
  selectWorkspace: (id: string) => void;
  selectTeam: (id: string) => void;
} | null>(null);
export function useAuth() {
  return useContext(AuthContext)!;
}
export function useData() {
  return useContext(DataContext)!;
}
const secureKey = "peregrine.session.v1";
const pendingKey = "peregrine.revocations.v1";
async function flushRevocations() {
  const stored = await SecureStore.getItemAsync(pendingKey);
  if (!stored) return;
  const remaining: { origin: string; token: string; expiresAt: string }[] = [];
  for (const pending of JSON.parse(stored)) {
    if (!validSession(pending.expiresAt)) continue;
    try {
      await createApiClient(pending.origin, () => pending.token).logout();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401))
        remaining.push(pending);
    }
  }
  if (remaining.length)
    await SecureStore.setItemAsync(pendingKey, JSON.stringify(remaining));
  else await SecureStore.deleteItemAsync(pendingKey);
}
export function Runtime({ children }: { children: React.ReactNode }) {
  const clearAccount = useRef<(() => Promise<void>) | null>(null);
  const [session, setSession] = useState<MobileSession | null>(null);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync(secureKey)
      .then(async (raw) => {
        if (raw) {
          const stored = JSON.parse(raw);
          const parsed = sessionSchema.safeParse(stored.session);
          if (
            stored.origin === API_URL &&
            parsed.success &&
            validSession(parsed.data.expiresAt)
          )
            setSession(parsed.data);
          else {
            await SecureStore.deleteItemAsync(secureKey);
            if (parsed.success)
              await AsyncStorage.removeItem(
                cacheKey(stored.origin, parsed.data.user.id),
              );
          }
        }
      })
      .catch(() => SecureStore.deleteItemAsync(secureKey))
      .finally(() => setReady(true));
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected =
        state.isConnected === true && state.isInternetReachable !== false;
      setOnline(connected);
      onlineManager.setOnline(connected);
      if (connected) void flushRevocations().catch(() => undefined);
    });
    const app = AppState.addEventListener("change", (state) =>
      focusManager.setFocused(state === "active"),
    );
    return () => {
      unsubscribe();
      app.remove();
    };
  }, []);
  const expire = useCallback(async () => {
    await clearAccount.current?.();
    await SecureStore.deleteItemAsync(secureKey);
    if (session)
      await AsyncStorage.multiRemove([
        cacheKey(API_URL, session.user.id),
        `selection:${API_URL}:${session.user.id}`,
      ]);
    setSession(null);
  }, [session]);
  useEffect(() => {
    if (!session) return;
    const check = () => {
      if (!validSession(session.expiresAt)) void expire();
    };
    const interval = setInterval(check, 30000);
    const listener = AppState.addEventListener("change", check);
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, [session, expire]);
  const auth: Auth = {
    session,
    ready,
    online,
    expire,
    login: async (email, password) => {
      if (!online) throw new Error("Connect to the internet to sign in.");
      const value = await createApiClient(API_URL, () => undefined).login(
        email.trim(),
        password,
      );
      await SecureStore.setItemAsync(
        secureKey,
        JSON.stringify({ origin: API_URL, session: value }),
      );
      setSession(value);
    },
    logout: async () => {
      if (session) {
        // Revocations can retry offline; task edits are never queued.
        const pending = JSON.parse(
          (await SecureStore.getItemAsync(pendingKey)) ?? "[]",
        );
        await SecureStore.setItemAsync(
          pendingKey,
          JSON.stringify([
            ...pending,
            {
              origin: API_URL,
              token: session.token,
              expiresAt: session.expiresAt,
            },
          ]),
        );
      }
      await expire();
      if (online) void flushRevocations().catch(() => undefined);
    },
  };
  return (
    <AuthContext.Provider value={auth}>
      {session ? (
        <AccountData
          key={session.token}
          session={session}
          clearAccount={clearAccount}
        >
          {children}
        </AccountData>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
function AccountData({
  session,
  children,
  clearAccount,
}: {
  session: MobileSession;
  children: React.ReactNode;
  clearAccount: React.MutableRefObject<(() => Promise<void>) | null>;
}) {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const [selectionReady, setSelectionReady] = useState(false);
  const [storage] = useState(() => accountStorage(AsyncStorage));
  const [workspaceId, setWorkspaceId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60000,
            gcTime: CACHE_MAX_AGE,
            retry: (count, error) =>
              !(error instanceof ApiError && error.status < 500) && count < 2,
          },
          mutations: { retry: false, networkMode: "always" },
        },
      }),
  );
  const persister = useMemo(
    () =>
      createAsyncStoragePersister({
        storage,
        key: cacheKey(API_URL, session.user.id),
        throttleTime: 0,
      }),
    [session.user.id, storage],
  );
  clearAccount.current = async () => {
    storage.disable();
    await client.cancelQueries();
    client.clear();
    await persister.removeClient();
  };
  const api = useMemo(
    () =>
      createApiClient(
        API_URL,
        () => session.token,
        (error) => {
          if (error.status === 401) {
            client.clear();
            void persister.removeClient();
            void authRef.current.expire();
          }
          if (error.status === 403) {
            // Keep the failing query so its access-denied state reaches the UI.
            client.removeQueries({
              predicate: (query) => query.state.status === "success",
            });
            void persister.removeClient();
            setWorkspaceId("");
            setTeamId("");
          }
        },
      ),
    [session.token, client, persister],
  );
  useEffect(() => {
    AsyncStorage.getItem(`selection:${API_URL}:${session.user.id}`)
      .then((raw) => {
        if (raw) {
          const value = JSON.parse(raw);
          setWorkspaceId(value.workspaceId ?? "");
          setTeamId(value.teamId ?? "");
        }
      })
      .catch(() => undefined)
      .finally(() => setSelectionReady(true));
    return () => {
      void client.cancelQueries();
    };
  }, [session.user.id, client]);
  function selection(workspace: string, team: string) {
    setWorkspaceId(workspace);
    setTeamId(team);
    void AsyncStorage.setItem(
      `selection:${API_URL}:${session.user.id}`,
      JSON.stringify({ workspaceId: workspace, teamId: team }),
    );
  }
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE,
        buster: "v1",
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" &&
            canReadCache(query.state.dataUpdatedAt),
        },
      }}
    >
      <DataContext.Provider
        value={{
          api,
          workspaceId,
          teamId,
          selectWorkspace: (id) => selection(id, ""),
          selectTeam: (id) => selection(workspaceId, id),
        }}
      >
        {selectionReady ? children : <Boot />}
      </DataContext.Provider>
    </PersistQueryClientProvider>
  );
}
export function useWrite() {
  const { online, session } = useAuth();
  const client = useQueryClient();
  return {
    writable: online && !!session && validSession(session.expiresAt),
    check: () => {
      if (!online || !session || !validSession(session.expiresAt))
        throw new Error("Connect to the internet to save changes.");
    },
    refresh: () => client.invalidateQueries(),
  };
}
export function Boot() {
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
      <Text>Opening Peregrine…</Text>
    </View>
  );
}
