import { Tool, ToolContext } from "./index";
import { getValidAccessToken } from "@/lib/auth/refresh-token";

async function fetchDriveRaw(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<Response> {
  return fetch(
    `https://www.googleapis.com/drive/v3/${endpoint}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    }
  );
}

async function fetchDrive(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  userId?: string
): Promise<Response> {
  let response = await fetchDriveRaw(endpoint, accessToken, options);

  if (response.status === 401 && userId) {
    const newToken = await getValidAccessToken(userId);
    response = await fetchDriveRaw(endpoint, newToken, options);
  }

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Google Drive API error: ${response.status} - ${error}`);
  }

  return response;
}

async function fetchDocsRaw(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<Response> {
  return fetch(
    `https://docs.googleapis.com/v1/documents/${endpoint}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    }
  );
}

async function fetchDocs(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  userId?: string
): Promise<Response> {
  let response = await fetchDocsRaw(endpoint, accessToken, options);

  if (response.status === 401 && userId) {
    const newToken = await getValidAccessToken(userId);
    response = await fetchDocsRaw(endpoint, newToken, options);
  }

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Google Docs API error: ${response.status} - ${error}`);
  }

  return response;
}

export const docsTools: Tool[] = [
  {
    name: "docs_search",
    description: "Search Google Drive for documents",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query for document names or content",
        },
        mimeType: {
          type: "string",
          description: "Filter by MIME type (default: Google Docs)",
        },
        maxResults: {
          type: "number",
          description: "Maximum number of results (default: 10)",
        },
      },
      required: ["query"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { query, mimeType = "application/vnd.google-apps.document", maxResults = 10 } = input as {
        query: string;
        mimeType?: string;
        maxResults?: number;
      };

      const searchQuery = `name contains '${query}' and mimeType='${mimeType}' and trashed=false`;

      const response = await fetchDrive(
        `files?q=${encodeURIComponent(searchQuery)}&pageSize=${maxResults}&fields=files(id,name,mimeType,modifiedTime,webViewLink)`,
        context.accessToken,
        {},
        context.userId
      );

      const data = await response.json();

      return {
        documents: data.files || [],
        count: (data.files || []).length,
      };
    },
  },
  {
    name: "docs_read",
    description: "Read the content of a Google Doc",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the Google Doc to read",
        },
      },
      required: ["documentId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { documentId } = input as { documentId: string };

      const response = await fetchDocs(documentId, context.accessToken, {}, context.userId);
      const doc = await response.json();

      // Extract text content from the document structure
      let content = "";
      const extractText = (element: any): string => {
        if (element.paragraph) {
          return element.paragraph.elements
            ?.map((e: any) => e.textRun?.content || "")
            .join("") || "";
        }
        if (element.table) {
          return element.table.tableRows
            ?.map((row: any) =>
              row.tableCells
                ?.map((cell: any) =>
                  cell.content?.map(extractText).join("") || ""
                )
                .join("\t")
            )
            .join("\n") || "";
        }
        return "";
      };

      if (doc.body?.content) {
        content = doc.body.content.map(extractText).join("");
      }

      return {
        id: doc.documentId,
        title: doc.title,
        content: content.trim(),
        revisionId: doc.revisionId,
      };
    },
  },
  {
    name: "docs_create",
    description: "Create a new Google Doc",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "The title of the new document",
        },
        content: {
          type: "string",
          description: "Initial content for the document",
        },
        folderId: {
          type: "string",
          description: "Optional folder ID to create the document in",
        },
      },
      required: ["title"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { title, content, folderId } = input as {
        title: string;
        content?: string;
        folderId?: string;
      };

      // Create the document
      const createResponse = await fetchDocs("", context.accessToken, {
        method: "POST",
        body: JSON.stringify({ title }),
      }, context.userId);

      const doc = await createResponse.json();

      // Add content if provided
      if (content) {
        await fetchDocs(`${doc.documentId}:batchUpdate`, context.accessToken, {
          method: "POST",
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: content,
                },
              },
            ],
          }),
        }, context.userId);
      }

      // Move to folder if specified
      if (folderId) {
        await fetchDrive(
          `files/${doc.documentId}?addParents=${folderId}`,
          context.accessToken,
          { method: "PATCH" },
          context.userId
        );
      }

      return {
        success: true,
        documentId: doc.documentId,
        title: doc.title,
        url: `https://docs.google.com/document/d/${doc.documentId}/edit`,
        message: `Document "${title}" created successfully.`,
      };
    },
  },
  {
    name: "docs_update",
    description: "Update content in a Google Doc",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to update",
        },
        content: {
          type: "string",
          description: "Content to append to the document",
        },
        replaceAll: {
          type: "boolean",
          description: "If true, replace all content instead of appending",
        },
      },
      required: ["documentId", "content"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { documentId, content, replaceAll = false } = input as {
        documentId: string;
        content: string;
        replaceAll?: boolean;
      };

      if (replaceAll) {
        // Get current document to find content length
        const docResponse = await fetchDocs(documentId, context.accessToken, {}, context.userId);
        const doc = await docResponse.json();

        const endIndex = doc.body?.content?.[doc.body.content.length - 1]?.endIndex || 1;

        // Delete existing content and insert new
        const requests = [];
        if (endIndex > 2) {
          requests.push({
            deleteContentRange: {
              range: { startIndex: 1, endIndex: endIndex - 1 },
            },
          });
        }
        requests.push({
          insertText: {
            location: { index: 1 },
            text: content,
          },
        });

        await fetchDocs(`${documentId}:batchUpdate`, context.accessToken, {
          method: "POST",
          body: JSON.stringify({ requests }),
        }, context.userId);
      } else {
        // Append content
        const docResponse = await fetchDocs(documentId, context.accessToken, {}, context.userId);
        const doc = await docResponse.json();

        const endIndex = doc.body?.content?.[doc.body.content.length - 1]?.endIndex || 1;

        await fetchDocs(`${documentId}:batchUpdate`, context.accessToken, {
          method: "POST",
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: endIndex - 1 },
                  text: "\n" + content,
                },
              },
            ],
          }),
        }, context.userId);
      }

      return {
        success: true,
        documentId,
        message: "Document updated successfully.",
      };
    },
  },
  {
    name: "docs_share",
    description: "Share a Google Doc with someone (REQUIRES APPROVAL)",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to share",
        },
        email: {
          type: "string",
          description: "Email address to share with",
        },
        role: {
          type: "string",
          enum: ["reader", "commenter", "writer"],
          description: "Permission level to grant",
        },
      },
      required: ["documentId", "email", "role"],
    },
    requiresApproval: true,
    execute: async (input, context: ToolContext) => {
      const { documentId, email, role } = input as {
        documentId: string;
        email: string;
        role: string;
      };

      await fetchDrive(`files/${documentId}/permissions`, context.accessToken, {
        method: "POST",
        body: JSON.stringify({
          type: "user",
          role,
          emailAddress: email,
        }),
      }, context.userId);

      return {
        success: true,
        message: `Document shared with ${email} as ${role}.`,
      };
    },
  },
  {
    name: "docs_delete",
    description: "Delete a Google Doc (REQUIRES APPROVAL)",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to delete",
        },
      },
      required: ["documentId"],
    },
    requiresApproval: true,
    execute: async (input, context: ToolContext) => {
      const { documentId } = input as { documentId: string };

      await fetchDrive(`files/${documentId}`, context.accessToken, {
        method: "DELETE",
      }, context.userId);

      return {
        success: true,
        message: "Document deleted successfully.",
      };
    },
  },
];
