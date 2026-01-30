import { createClient } from "@/lib/db/supabase-server";
import { encryptToken, decryptToken } from "./token-encryption";
import { createLogger } from "@/lib/logger";

const log = createLogger("token-refresh");

export class TokenRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TokenRefreshError";
  }
}

/**
 * Returns a valid Google access token for the given user.
 * Automatically refreshes the token if it's expired or expiring within 5 minutes.
 */
export async function getValidAccessToken(userId: string): Promise<string> {
  const supabase = createClient();

  const { data: tokenData, error: tokenError } = await supabase
    .from("oauth_tokens")
    .select("access_token, refresh_token, expires_at")
    .eq("user_id", userId)
    .eq("provider", "google")
    .single();

  if (tokenError || !tokenData) {
    log.error("OAuth token not found in DB", undefined, { userId, dbError: tokenError?.message });
    throw new TokenRefreshError(
      "Google OAuth token not found. Please re-authenticate."
    );
  }

  const accessToken = decryptToken(tokenData.access_token);
  const refreshToken = tokenData.refresh_token
    ? decryptToken(tokenData.refresh_token)
    : null;

  // Check if token is still valid (with 5-minute buffer)
  const expiresAt = tokenData.expires_at
    ? new Date(tokenData.expires_at)
    : null;
  const now = new Date();
  const fiveMinutes = 5 * 60 * 1000;

  if (expiresAt && now.getTime() < expiresAt.getTime() - fiveMinutes) {
    log.debug("Token still valid", {
      userId,
      expiresAt: expiresAt.toISOString(),
      remainingMs: expiresAt.getTime() - now.getTime(),
    });
    return accessToken;
  }

  // Token is expired or expiring — refresh it
  log.info("Token expired or expiring, refreshing", {
    userId,
    expiresAt: expiresAt?.toISOString() || "unknown",
    hasRefreshToken: !!refreshToken,
  });

  if (!refreshToken) {
    log.error("No refresh token available", undefined, { userId });
    throw new TokenRefreshError(
      "Access token expired and no refresh token available. Please re-authenticate."
    );
  }

  const refreshResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!refreshResponse.ok) {
    const errorText = await refreshResponse.text();
    log.error("Google token refresh API failed", undefined, {
      userId,
      status: refreshResponse.status,
      responseBody: errorText,
    });
    throw new TokenRefreshError(
      `Token refresh failed (${refreshResponse.status}): ${errorText}`
    );
  }

  const refreshData = await refreshResponse.json();
  const newAccessToken: string = refreshData.access_token;
  const newExpiresAt = new Date(
    Date.now() + refreshData.expires_in * 1000
  ).toISOString();

  log.info("Token refreshed successfully", { userId, newExpiresAt });

  // Update stored tokens (encrypted)
  const { error: updateError } = await supabase
    .from("oauth_tokens")
    .update({
      access_token: encryptToken(newAccessToken),
      expires_at: newExpiresAt,
    })
    .eq("user_id", userId)
    .eq("provider", "google");

  if (updateError) {
    log.error("Failed to persist refreshed token to DB", updateError, { userId });
  }

  return newAccessToken;
}
