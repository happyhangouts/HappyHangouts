export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: T | null;
  errorMessage?: string;
}

function normalizeFetchErrorMessage(err: unknown): string {
  const msg = String((err as { message?: string } | null)?.message || "").trim();
  const lower = msg.toLowerCase();
  if (
    lower.includes("did not match the expected pattern") ||
    lower.includes("unexpected token") ||
    lower.includes("json parse error")
  ) {
    return "The API returned an unexpected response format instead of JSON. Please try again.";
  }
  return msg || "Network request failed. Please try again.";
}

export async function safeParseJsonResponse<T = Record<string, unknown>>(
  res: Response
): Promise<SafeJsonResult<T>> {
  const status = res.status;
  let rawText = "";
  try {
    rawText = await res.text();
  } catch (err) {
    return {
      ok: false,
      status,
      isJson: false,
      data: null,
      errorMessage: normalizeFetchErrorMessage(err),
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: res.ok,
      status,
      isJson: false,
      data: null,
      errorMessage: res.ok
        ? undefined
        : `Server returned empty response (HTTP ${status}).`,
    };
  }

  const looksHtml =
    trimmed.startsWith("<!") ||
    trimmed.startsWith("<html") ||
    trimmed.startsWith("<HTML");

  if (looksHtml) {
    return {
      ok: false,
      status,
      isJson: false,
      data: null,
      errorMessage: `API endpoint returned an HTML page (HTTP ${status}) instead of JSON.`,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T & { error?: string; message?: string };
    return {
      ok: res.ok,
      status,
      isJson: true,
      data: parsed,
      errorMessage:
        typeof parsed?.error === "string"
          ? parsed.error
          : typeof parsed?.message === "string" && !res.ok
          ? parsed.message
          : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      status,
      isJson: false,
      data: null,
      errorMessage: normalizeFetchErrorMessage(err),
    };
  }
}

export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const res = await fetch(input, init);
    return await safeParseJsonResponse<T>(res);
  } catch (err) {
    return {
      ok: false,
      status: 0,
      isJson: false,
      data: null,
      errorMessage: normalizeFetchErrorMessage(err),
    };
  }
}
