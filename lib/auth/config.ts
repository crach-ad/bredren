import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { createClient } from "@/lib/db/supabase-server";
import { encryptToken } from "./token-encryption";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          access_type: "offline",
          response_type: "code",
          scope: [
            "openid",
            "email",
            "profile",
            "https://www.googleapis.com/auth/gmail.readonly",
            "https://www.googleapis.com/auth/gmail.send",
            "https://www.googleapis.com/auth/gmail.compose",
            "https://www.googleapis.com/auth/drive.readonly",
            "https://www.googleapis.com/auth/documents",
            "https://www.googleapis.com/auth/calendar",
          ].join(" "),
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google" && account.access_token && user.email) {
        const supabase = createClient();

        // Check if user already exists
        const { data: existing } = await supabase
          .from("users")
          .select("id")
          .eq("email", user.email)
          .single();

        if (!existing) {
          // Insert new user (let Supabase generate the UUID)
          const { error: userError } = await supabase
            .from("users")
            .insert({
              email: user.email,
              name: user.name || null,
              image: user.image || null,
            });

          if (userError) {
            console.error("Error inserting user:", userError);
            return false;
          }
        } else {
          // Update existing user info
          await supabase
            .from("users")
            .update({
              name: user.name || null,
              image: user.image || null,
            })
            .eq("id", existing.id);
        }

        // Fetch the Supabase user ID
        const { data: dbUser } = await supabase
          .from("users")
          .select("id")
          .eq("email", user.email)
          .single();

        if (dbUser) {
          // Store/update OAuth tokens
          const tokenPayload: Record<string, unknown> = {
            user_id: dbUser.id,
            provider: "google",
            access_token: encryptToken(account.access_token),
            expires_at: account.expires_at
              ? new Date(account.expires_at * 1000).toISOString()
              : null,
            scopes: account.scope?.split(" ") || [],
          };

          // Only set refresh_token if Google actually provided one.
          // On re-login Google omits it, so we must preserve the existing value.
          if (account.refresh_token) {
            tokenPayload.refresh_token = encryptToken(account.refresh_token);
          }

          const { error: tokenError } = await supabase
            .from("oauth_tokens")
            .upsert(tokenPayload, { onConflict: "user_id,provider" });

          if (tokenError) {
            console.error("Error storing OAuth tokens:", tokenError);
          }

          // Create default workspace if not exists
          const { data: workspace } = await supabase
            .from("workspaces")
            .select("id")
            .eq("user_id", dbUser.id)
            .single();

          if (!workspace) {
            await supabase.from("workspaces").insert({
              user_id: dbUser.id,
              name: "My Workspace",
              slug: `workspace-${dbUser.id.slice(0, 8)}`,
              tool_permissions: {
                gmail: true,
                docs: true,
                tasks: true,
                calendar: true,
              },
            });
          }
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user?.email) {
        // Look up the Supabase UUID for this user
        const supabase = createClient();
        const { data: dbUser } = await supabase
          .from("users")
          .select("id")
          .eq("email", user.email)
          .single();
        if (dbUser) {
          token.id = dbUser.id;
        }
      }
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session as any).accessToken = token.accessToken;
      }
      return session;
    },
  },
  pages: {
    signIn: "/",
    error: "/",
  },
  session: {
    strategy: "jwt",
  },
};
