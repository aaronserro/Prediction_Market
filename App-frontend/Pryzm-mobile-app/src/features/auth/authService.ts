import { FIXTURE_DATA_ENABLED } from "../../constants/config";
import { apiClient } from "../../services/api/client";
import { clearToken, saveToken } from "../../services/storage/authStorage";
import type { AuthResponse, LoginRequest, MeResponse } from "../../types/api";

type SignupRequest = LoginRequest & {
  email: string;
};

function requireBearerResponse(data: AuthResponse): asserts data is AuthResponse & {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
} {
  if (
    data.tokenType !== "Bearer"
    || !data.accessToken
    || typeof data.expiresIn !== "number"
    || data.expiresIn <= 0
  ) {
    throw new Error("Invalid Bearer authentication response");
  }
}

async function persistBearerResponse(data: AuthResponse) {
  requireBearerResponse(data);
  await saveToken(data.accessToken);
  return data;
}

export async function login({ username, password, mfaCode }: LoginRequest) {
  if (FIXTURE_DATA_ENABLED) {
    if (!username.trim() || !password) throw new Error("Enter your username and password.");
    const data: AuthResponse = {
      username: username.trim(),
      tokenType: "Bearer",
      accessToken: "fixture-session-token",
      expiresIn: 900,
    };
    return persistBearerResponse(data);
  }

  const trimmedMfaCode = mfaCode?.trim();
  const data = await apiClient.post<AuthResponse>("/auth/login", {
    username: username.trim(),
    password,
    ...(trimmedMfaCode ? { mfaCode: trimmedMfaCode } : {}),
  }, {
    auth: "none",
    headers: { "X-Auth-Mode": "bearer" },
  });

  return persistBearerResponse(data);
}

export async function signup({ username, password, email }: SignupRequest) {
  if (FIXTURE_DATA_ENABLED) {
    if (!username.trim() || !password || !email.trim()) {
      throw new Error("Enter your username, email, and password.");
    }
    const data: AuthResponse = {
      username: username.trim(),
      tokenType: "Bearer",
      accessToken: "fixture-session-token",
      expiresIn: 900,
    };
    return persistBearerResponse(data);
  }

  const data = await apiClient.post<AuthResponse>("/auth/signup", {
    username: username.trim(),
    password,
    email: email.trim(),
  }, {
    auth: "none",
    headers: { "X-Auth-Mode": "bearer" },
  });

  return persistBearerResponse(data);
}

export async function getCurrentUser(): Promise<MeResponse> {
  if (FIXTURE_DATA_ENABLED) {
    return { userId: null, username: "fixture-user", roles: ["ROLE_USER"] };
  }

  return apiClient.get<MeResponse>("/auth/me", { auth: "required" });
}

export async function logout(): Promise<void> {
  if (!FIXTURE_DATA_ENABLED) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    try {
      await apiClient.post<void>("/auth/logout", undefined, {
        auth: "required",
        signal: controller.signal,
      });
    } catch {
      // Local logout must still complete when the server is unreachable.
    } finally {
      clearTimeout(timeout);
    }
  }

  // Bearer tokens remain server-valid until their 15-minute expiry unless the
  // account token version changes; logout always removes the local credential.
  await clearToken();
}

/** The emailed link opens the web app, where the new password is set. */
export async function requestPasswordReset(email: string): Promise<void> {
  if (FIXTURE_DATA_ENABLED) return;
  await apiClient.post<unknown>("/auth/forgot-password", { email: email.trim() }, {
    auth: "none",
    headers: { "X-Auth-Mode": "bearer" },
  });
}

export async function resendVerification(): Promise<void> {
  if (FIXTURE_DATA_ENABLED) return;
  await apiClient.post<void>("/auth/resend-verification", undefined, { auth: "required" });
}

/** Other devices are signed out; the returned token keeps this one signed in. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (FIXTURE_DATA_ENABLED) return;
  const data = await apiClient.post<AuthResponse>("/auth/change-password", {
    currentPassword,
    newPassword,
  }, {
    auth: "required",
    headers: { "X-Auth-Mode": "bearer" },
  });
  await persistBearerResponse(data);
}
