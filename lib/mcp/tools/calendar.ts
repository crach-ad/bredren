import { Tool, ToolContext } from "./index";
import { getValidAccessToken } from "@/lib/auth/refresh-token";

async function fetchCalendarRaw(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<Response> {
  return fetch(
    `https://www.googleapis.com/calendar/v3/${endpoint}`,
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

async function fetchCalendar(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  userId?: string
): Promise<Response> {
  let response = await fetchCalendarRaw(endpoint, accessToken, options);

  if (response.status === 401 && userId) {
    const newToken = await getValidAccessToken(userId);
    response = await fetchCalendarRaw(endpoint, newToken, options);
  }

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Google Calendar API error: ${response.status} - ${error}`);
  }

  return response;
}

export const calendarTools: Tool[] = [
  {
    name: "calendar_list_events",
    description: "List upcoming calendar events",
    inputSchema: {
      type: "object",
      properties: {
        timeMin: {
          type: "string",
          description: "Start time for event search (ISO 8601). Defaults to now.",
        },
        timeMax: {
          type: "string",
          description: "End time for event search (ISO 8601). Defaults to 7 days from now.",
        },
        maxResults: {
          type: "number",
          description: "Maximum number of events to return (default: 10)",
        },
        calendarId: {
          type: "string",
          description: "Calendar ID (default: primary)",
        },
      },
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const {
        timeMin = new Date().toISOString(),
        timeMax = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        maxResults = 10,
        calendarId = "primary",
      } = input as {
        timeMin?: string;
        timeMax?: string;
        maxResults?: number;
        calendarId?: string;
      };

      const params = new URLSearchParams({
        timeMin,
        timeMax,
        maxResults: maxResults.toString(),
        singleEvents: "true",
        orderBy: "startTime",
      });

      const response = await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events?${params}`,
        context.accessToken,
        {},
        context.userId
      );

      const data = await response.json();

      return {
        events: (data.items || []).map((event: any) => ({
          id: event.id,
          summary: event.summary,
          description: event.description,
          start: event.start?.dateTime || event.start?.date,
          end: event.end?.dateTime || event.end?.date,
          location: event.location,
          attendees: event.attendees?.map((a: any) => ({
            email: a.email,
            responseStatus: a.responseStatus,
          })),
          htmlLink: event.htmlLink,
        })),
        count: (data.items || []).length,
      };
    },
  },
  {
    name: "calendar_get_event",
    description: "Get details of a specific calendar event",
    inputSchema: {
      type: "object",
      properties: {
        eventId: {
          type: "string",
          description: "The ID of the event to retrieve",
        },
        calendarId: {
          type: "string",
          description: "Calendar ID (default: primary)",
        },
      },
      required: ["eventId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { eventId, calendarId = "primary" } = input as {
        eventId: string;
        calendarId?: string;
      };

      const response = await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
        context.accessToken,
        {},
        context.userId
      );

      const event = await response.json();

      return {
        id: event.id,
        summary: event.summary,
        description: event.description,
        start: event.start?.dateTime || event.start?.date,
        end: event.end?.dateTime || event.end?.date,
        location: event.location,
        attendees: event.attendees?.map((a: any) => ({
          email: a.email,
          displayName: a.displayName,
          responseStatus: a.responseStatus,
        })),
        organizer: event.organizer,
        htmlLink: event.htmlLink,
        conferenceData: event.conferenceData,
      };
    },
  },
  {
    name: "calendar_create_event",
    description: "Create a new calendar event (REQUIRES APPROVAL)",
    inputSchema: {
      type: "object",
      properties: {
        summary: {
          type: "string",
          description: "Event title",
        },
        description: {
          type: "string",
          description: "Event description",
        },
        start: {
          type: "string",
          description: "Start time in ISO 8601 format",
        },
        end: {
          type: "string",
          description: "End time in ISO 8601 format",
        },
        location: {
          type: "string",
          description: "Event location",
        },
        attendees: {
          type: "array",
          items: { type: "string" },
          description: "List of attendee email addresses",
        },
        calendarId: {
          type: "string",
          description: "Calendar ID (default: primary)",
        },
      },
      required: ["summary", "start", "end"],
    },
    requiresApproval: true,
    execute: async (input, context: ToolContext) => {
      const {
        summary,
        description,
        start,
        end,
        location,
        attendees = [],
        calendarId = "primary",
      } = input as {
        summary: string;
        description?: string;
        start: string;
        end: string;
        location?: string;
        attendees?: string[];
        calendarId?: string;
      };

      const eventBody: any = {
        summary,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
      };

      if (description) eventBody.description = description;
      if (location) eventBody.location = location;
      if (attendees.length > 0) {
        eventBody.attendees = attendees.map((email) => ({ email }));
      }

      const response = await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events`,
        context.accessToken,
        {
          method: "POST",
          body: JSON.stringify(eventBody),
        },
        context.userId
      );

      const event = await response.json();

      return {
        success: true,
        eventId: event.id,
        htmlLink: event.htmlLink,
        message: `Event "${summary}" created successfully.`,
      };
    },
  },
  {
    name: "calendar_update_event",
    description: "Update an existing calendar event",
    inputSchema: {
      type: "object",
      properties: {
        eventId: {
          type: "string",
          description: "The ID of the event to update",
        },
        summary: {
          type: "string",
          description: "New event title",
        },
        description: {
          type: "string",
          description: "New event description",
        },
        start: {
          type: "string",
          description: "New start time in ISO 8601 format",
        },
        end: {
          type: "string",
          description: "New end time in ISO 8601 format",
        },
        location: {
          type: "string",
          description: "New event location",
        },
        calendarId: {
          type: "string",
          description: "Calendar ID (default: primary)",
        },
      },
      required: ["eventId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { eventId, summary, description, start, end, location, calendarId = "primary" } =
        input as {
          eventId: string;
          summary?: string;
          description?: string;
          start?: string;
          end?: string;
          location?: string;
          calendarId?: string;
        };

      // Get current event first
      const currentResponse = await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
        context.accessToken,
        {},
        context.userId
      );
      const currentEvent = await currentResponse.json();

      const updates: any = { ...currentEvent };
      if (summary) updates.summary = summary;
      if (description) updates.description = description;
      if (start) updates.start = { dateTime: start, timeZone: "UTC" };
      if (end) updates.end = { dateTime: end, timeZone: "UTC" };
      if (location) updates.location = location;

      const response = await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
        context.accessToken,
        {
          method: "PUT",
          body: JSON.stringify(updates),
        },
        context.userId
      );

      const event = await response.json();

      return {
        success: true,
        eventId: event.id,
        message: "Event updated successfully.",
      };
    },
  },
  {
    name: "calendar_delete_event",
    description: "Delete a calendar event (REQUIRES APPROVAL)",
    inputSchema: {
      type: "object",
      properties: {
        eventId: {
          type: "string",
          description: "The ID of the event to delete",
        },
        calendarId: {
          type: "string",
          description: "Calendar ID (default: primary)",
        },
      },
      required: ["eventId"],
    },
    requiresApproval: true,
    execute: async (input, context: ToolContext) => {
      const { eventId, calendarId = "primary" } = input as {
        eventId: string;
        calendarId?: string;
      };

      await fetchCalendar(
        `calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
        context.accessToken,
        { method: "DELETE" },
        context.userId
      );

      return {
        success: true,
        message: "Event deleted successfully.",
      };
    },
  },
];
