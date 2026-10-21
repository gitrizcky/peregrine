import React, { useState } from "react";
import { useAuth } from "../src/runtime";
import { Screen, Label, Field, Button, ErrorText } from "../src/ui";
export default function Login() {
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  return (
    <Screen title="Your work, wherever you are.">
      <Label muted>Sign in with your existing Peregrine account.</Label>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
      />
      <ErrorText error={error} />
      <Button
        title={busy ? "Signing in…" : "Sign in"}
        disabled={busy || !auth.online || !email || !password}
        onPress={async () => {
          setBusy(true);
          setError(undefined);
          try {
            await auth.login(email, password);
          } catch (e) {
            setError(e);
          } finally {
            setBusy(false);
          }
        }}
      />
    </Screen>
  );
}
