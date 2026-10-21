import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";
import { useAuth } from "./runtime";
import { canReadCache } from "./session-policy";
export function useColors() {
  return useColorScheme() === "dark"
    ? {
        bg: "#111216",
        card: "#1b1d24",
        text: "#f4f4f5",
        muted: "#a1a1aa",
        border: "#363943",
        accent: "#8b8aff",
        danger: "#fda4af",
      }
    : {
        bg: "#f7f7fa",
        card: "#ffffff",
        text: "#1d1e25",
        muted: "#60616e",
        border: "#dedee7",
        accent: "#5650d8",
        danger: "#b42338",
      };
}
export function Screen({
  title,
  children,
  scroll = true,
}: {
  title?: string;
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const c = useColors();
  const auth = useAuth();
  const content = (
    <>
      {title && <Label heading>{title}</Label>}
      {auth && !auth.online && (
        <Label muted>
          Offline · Showing saved work. Connect to save changes.
        </Label>
      )}
      {children}
    </>
  );
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.screen}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.screen, { flex: 1 }]}>{content}</View>
      )}
    </SafeAreaView>
  );
}
export function Label({
  children,
  muted = false,
  heading = false,
}: {
  children: React.ReactNode;
  muted?: boolean;
  heading?: boolean;
}) {
  const c = useColors();
  return (
    <Text
      style={{
        color: muted ? c.muted : c.text,
        fontSize: heading ? 25 : 16,
        fontWeight: heading ? "700" : "400",
        lineHeight: heading ? 32 : 24,
      }}
    >
      {children}
    </Text>
  );
}
export function Card({
  children,
  onPress,
  label,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  label?: string;
}) {
  const c = useColors();
  const style = [
    styles.card,
    { backgroundColor: c.card, borderColor: c.border },
  ];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
    >
      {children}
    </Pressable>
  ) : (
    <View style={style}>{children}</View>
  );
}
export function Button({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        { backgroundColor: c.accent, opacity: disabled ? 0.45 : 1 },
      ]}
    >
      <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 5 }}>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[
          styles.input,
          { color: c.text, backgroundColor: c.card, borderColor: c.border },
          props.multiline && { minHeight: 100, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Select({
  label,
  value,
  options,
  onChange,
  enabled = true,
}: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  onChange: (value: string) => void;
  enabled?: boolean;
}) {
  const c = useColors();
  return (
    <View>
      <Label>{label}</Label>
      <Picker
        accessibilityLabel={label}
        selectedValue={value}
        enabled={enabled}
        onValueChange={onChange}
        style={{ color: c.text, backgroundColor: c.card }}
        dropdownIconColor={c.text}
      >
        {options.map((o) => (
          <Picker.Item key={o.id} label={o.name} value={o.id} />
        ))}
      </Picker>
    </View>
  );
}
export function ErrorText({ error }: { error: unknown }) {
  const c = useColors();
  return error ? (
    <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 16 }}>
      {error instanceof Error ? error.message : "Something went wrong."}
    </Text>
  ) : null;
}
export function ReadState({
  query,
  children,
}: {
  query: {
    data: unknown;
    error: unknown;
    isPending: boolean;
    isFetching: boolean;
    dataUpdatedAt: number;
    refetch: () => unknown;
  };
  children: React.ReactNode;
}) {
  const { online } = useAuth();
  if (!query.data || !canReadCache(query.dataUpdatedAt))
    return (
      <View style={{ gap: 12 }}>
        {query.isFetching && <ActivityIndicator />}
        <ErrorText error={query.error} />
        <Label muted>
          {online
            ? "Loading work…"
            : "This work has not been saved on this device, or its cache has expired."}
        </Label>
        {online && (
          <Button
            title="Retry"
            onPress={() => {
              void query.refetch();
            }}
          />
        )}
      </View>
    );
  return (
    <>
      <Label muted>
        Updated {new Date(query.dataUpdatedAt).toLocaleString()}
        {query.isFetching ? " · Refreshing…" : ""}
      </Label>
      <ErrorText error={query.error} />
      {children}
    </>
  );
}
export const styles = StyleSheet.create({
  screen: { padding: 18, gap: 16, paddingBottom: 32 },
  card: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 14,
    gap: 8,
    minHeight: 56,
  },
  button: {
    minHeight: 48,
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 48,
    fontSize: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
});
