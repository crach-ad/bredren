import { Tool, ToolContext } from "./index";
import { getValidAccessToken } from "@/lib/auth/refresh-token";
import { createLogger } from "@/lib/logger";

const log = createLogger("gmail");

async function fetchGmailRaw(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<Response> {
  const method = options.method || "GET";
  log.debug(`Gmail API request: ${method} ${endpoint}`);

  const response = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    }
  );

  log.debug(`Gmail API response: ${response.status} for ${method} ${endpoint}`);
  return response;
}

async function fetchGmail(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  userId?: string
): Promise<Response> {
  let response = await fetchGmailRaw(endpoint, accessToken, options);

  if (response.status === 401 && userId) {
    log.warn("Gmail API returned 401, attempting token refresh", { endpoint, userId });
    const newToken = await getValidAccessToken(userId);
    log.info("Token refreshed, retrying Gmail API call", { endpoint });
    response = await fetchGmailRaw(endpoint, newToken, options);
  }

  if (!response.ok) {
    const errorBody = await response.text();
    log.error("Gmail API call failed", undefined, {
      endpoint,
      method: options.method || "GET",
      status: response.status,
      responseBody: errorBody,
    });
    throw new Error(`Gmail API error: ${response.status} - ${errorBody}`);
  }

  return response;
}

export const gmailTools: Tool[] = [
  {
    name: "gmail_search",
    description: "Search emails by query. Use Gmail search syntax (from:, to:, subject:, is:unread, etc.)",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Gmail search query (e.g., 'from:boss@company.com is:unread')",
        },
        maxResults: {
          type: "number",
          description: "Maximum number of results to return (default: 10)",
        },
      },
      required: ["query"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { query, maxResults = 10 } = input as {
        query: string;
        maxResults?: number;
      };

      const response = await fetchGmail(
        `messages?q=${encodeURIComponent(query)}&maxResults=${maxResults}`,
        context.accessToken,
        {},
        context.userId
      );

      const data = await response.json();
      const messages = data.messages || [];

      // Fetch details for each message
      const details = await Promise.all(
        messages.slice(0, maxResults).map(async (msg: { id: string }) => {
          const msgResponse = await fetchGmail(
            `messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
            context.accessToken,
            {},
            context.userId
          );
          return msgResponse.json();
        })
      );

      return details.map((msg: any) => {
        const headers = msg.payload?.headers || [];
        return {
          id: msg.id,
          threadId: msg.threadId,
          snippet: msg.snippet,
          from: headers.find((h: any) => h.name === "From")?.value,
          subject: headers.find((h: any) => h.name === "Subject")?.value,
          date: headers.find((h: any) => h.name === "Date")?.value,
        };
      });
    },
  },
  {
    name: "gmail_read",
    description: "Read the full content of a specific email by ID",
    inputSchema: {
      type: "object",
      properties: {
        messageId: {
          type: "string",
          description: "The ID of the email message to read",
        },
      },
      required: ["messageId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { messageId } = input as { messageId: string };

      const response = await fetchGmail(
        `messages/${messageId}?format=full`,
        context.accessToken,
        {},
        context.userId
      );

      const msg = await response.json();
      const headers = msg.payload?.headers || [];

      // Extract body
      let body = "";
      const extractBody = (part: any): string => {
        if (part.mimeType === "text/plain" && part.body?.data) {
          return Buffer.from(part.body.data, "base64").toString("utf-8");
        }
        if (part.parts) {
          return part.parts.map(extractBody).join("\n");
        }
        return "";
      };

      body = extractBody(msg.payload);

      return {
        id: msg.id,
        threadId: msg.threadId,
        from: headers.find((h: any) => h.name === "From")?.value,
        to: headers.find((h: any) => h.name === "To")?.value,
        subject: headers.find((h: any) => h.name === "Subject")?.value,
        date: headers.find((h: any) => h.name === "Date")?.value,
        body: body.trim(),
        labels: msg.labelIds,
      };
    },
  },
  {
    name: "gmail_draft_reply",
    description: "Create a draft reply to an email (does not send)",
    inputSchema: {
      type: "object",
      properties: {
        messageId: {
          type: "string",
          description: "The ID of the email to reply to",
        },
        body: {
          type: "string",
          description: "The body of the reply",
        },
        subject: {
          type: "string",
          description: "Optional subject override (defaults to Re: original subject)",
        },
      },
      required: ["messageId", "body"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { messageId, body, subject } = input as {
        messageId: string;
        body: string;
        subject?: string;
      };

      // Get original message for threading
      const originalResponse = await fetchGmail(
        `messages/${messageId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Message-ID`,
        context.accessToken,
        {},
        context.userId
      );
      const original = await originalResponse.json();
      const headers = original.payload?.headers || [];

      const from = headers.find((h: any) => h.name === "From")?.value;
      const originalSubject = headers.find((h: any) => h.name === "Subject")?.value;
      const messageIdHeader = headers.find((h: any) => h.name === "Message-ID")?.value;

      const replySubject = subject || `Re: ${originalSubject}`;
      const rawMessage = [
        `To: ${from}`,
        `Subject: ${replySubject}`,
        `In-Reply-To: ${messageIdHeader}`,
        `References: ${messageIdHeader}`,
        "",
        body,
      ].join("\r\n");

      const encodedMessage = Buffer.from(rawMessage)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const response = await fetchGmail("drafts", context.accessToken, {
        method: "POST",
        body: JSON.stringify({
          message: {
            raw: encodedMessage,
            threadId: original.threadId,
          },
        }),
      }, context.userId);

      const draft = await response.json();

      return {
        success: true,
        draftId: draft.id,
        message: "Draft created successfully. Use gmail_send to send it.",
      };
    },
  },
  {
    name: "gmail_send",
    description: "Send an email (REQUIRES APPROVAL). Can send a new email or an existing draft.",
    inputSchema: {
      type: "object",
      properties: {
        to: {
          type: "string",
          description: "Recipient email address",
        },
        subject: {
          type: "string",
          description: "Email subject",
        },
        body: {
          type: "string",
          description: "Email body",
        },
        draftId: {
          type: "string",
          description: "Optional draft ID to send instead of composing new",
        },
        replyToMessageId: {
          type: "string",
          description: "Optional message ID if this is a reply",
        },
      },
      required: ["to", "subject", "body"],
    },
    requiresApproval: true,
    execute: async (input, context: ToolContext) => {
      const { to, subject, body, draftId, replyToMessageId } = input as {
        to: string;
        subject: string;
        body: string;
        draftId?: string;
        replyToMessageId?: string;
      };

      log.info("gmail_send invoked", {
        to,
        subject,
        hasDraftId: !!draftId,
        hasReplyTo: !!replyToMessageId,
        userId: context.userId,
      });

      if (draftId) {
        log.info("Sending existing draft", { draftId });
        // Send existing draft
        const response = await fetchGmail(
          `drafts/send`,
          context.accessToken,
          {
            method: "POST",
            body: JSON.stringify({ id: draftId }),
          },
          context.userId
        );
        const result = await response.json();
        log.info("Draft sent successfully", { draftId, messageId: result.id });
        return {
          success: true,
          messageId: result.id,
          message: "Email sent successfully from draft.",
        };
      }

      // Compose and send new email
      let rawMessage = [`To: ${to}`, `Subject: ${subject}`, "", body].join(
        "\r\n"
      );

      if (replyToMessageId) {
        log.info("Composing reply email", { replyToMessageId });
        // Get original for threading
        const originalResponse = await fetchGmail(
          `messages/${replyToMessageId}?format=metadata&metadataHeaders=Message-ID`,
          context.accessToken,
          {},
          context.userId
        );
        const original = await originalResponse.json();
        const messageIdHeader = original.payload?.headers?.find(
          (h: any) => h.name === "Message-ID"
        )?.value;

        log.debug("Original message headers retrieved", {
          replyToMessageId,
          messageIdHeader: messageIdHeader || "NOT_FOUND",
        });

        rawMessage = [
          `To: ${to}`,
          `Subject: ${subject}`,
          `In-Reply-To: ${messageIdHeader}`,
          `References: ${messageIdHeader}`,
          "",
          body,
        ].join("\r\n");
      }

      const encodedMessage = Buffer.from(rawMessage)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      log.info("Sending email via Gmail API", { to, subject });

      const response = await fetchGmail("messages/send", context.accessToken, {
        method: "POST",
        body: JSON.stringify({ raw: encodedMessage }),
      }, context.userId);

      const result = await response.json();

      log.info("Email sent successfully", { messageId: result.id, to, subject });

      return {
        success: true,
        messageId: result.id,
        message: "Email sent successfully.",
      };
    },
  },
];
