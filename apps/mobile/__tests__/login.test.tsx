import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import Login from "../app/login";
const mockLogin = jest.fn();
let mockOnline = true;
jest.mock("../src/runtime", () => ({
  useAuth: () => ({ login: mockLogin, online: mockOnline }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
}));
jest.mock("@react-native-picker/picker", () => ({
  Picker: Object.assign(require("react-native").View, {
    Item: require("react-native").View,
  }),
}));
beforeEach(() => {
  mockOnline = true;
  mockLogin.mockReset();
});
it("passes credentials to sign in", async () => {
  mockLogin.mockResolvedValue(undefined);
  const view = render(<Login />);
  fireEvent.changeText(view.getByLabelText("Email"), "maya@example.com");
  fireEvent.changeText(view.getByLabelText("Password"), "password123");
  fireEvent.press(view.getByText("Sign in"));
  await waitFor(() =>
    expect(mockLogin).toHaveBeenCalledWith("maya@example.com", "password123"),
  );
});
it("disables sign in offline", () => {
  mockOnline = false;
  const view = render(<Login />);
  expect(view.getByRole("button", { name: "Sign in" })).toBeDisabled();
});
it("shows login errors", async () => {
  mockLogin.mockRejectedValue(new Error("Invalid email or password."));
  const view = render(<Login />);
  fireEvent.changeText(view.getByLabelText("Email"), "maya@example.com");
  fireEvent.changeText(view.getByLabelText("Password"), "wrong");
  fireEvent.press(view.getByText("Sign in"));
  await waitFor(() =>
    expect(view.getByText("Invalid email or password.")).toBeTruthy(),
  );
});
