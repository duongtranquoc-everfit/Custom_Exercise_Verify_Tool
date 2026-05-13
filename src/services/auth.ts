export type AuthError = { kind: "user_cancelled" | "no_token" | "auth_failed"; message: string };

export async function getAuthToken(interactive: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      if (chrome.runtime.lastError || !token) {
        const msg = chrome.runtime.lastError?.message ?? "No token returned";
        const kind: AuthError["kind"] = msg.includes("did not approve") ? "user_cancelled" : "no_token";
        reject({ kind, message: msg } satisfies AuthError);
        return;
      }
      resolve(typeof token === "string" ? token : (token as chrome.identity.GetAuthTokenResult).token!);
    });
  });
}

export async function removeCachedToken(token: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.identity.removeCachedAuthToken({ token }, () => resolve());
  });
}

export async function signOut(): Promise<void> {
  try {
    const token = await getAuthToken(false);
    await removeCachedToken(token);
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: "POST",
    });
  } catch {
    // No cached token — already signed out.
  }
}

/**
 * Fetch with one transparent re-auth retry on 401.
 */
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token = await getAuthToken(true);
  let res = await callWithToken(input, init, token);
  if (res.status !== 401) return res;

  await removeCachedToken(token);
  token = await getAuthToken(true);
  res = await callWithToken(input, init, token);
  return res;
}

async function callWithToken(input: string, init: RequestInit, token: string): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(input, { ...init, headers });
}
