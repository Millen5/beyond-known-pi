// Server-side identity verification; never trust browser-supplied UID.
export async function verifyPioneer(token, fetcher = fetch) {
  if (typeof token !== "string" || !token.trim() || token.length > 8192) throw new Error("Invalid token");
  const response = await fetcher("https://api.minepi.com/v2/me", {
    headers: {Authorization: "Bearer " + token}, redirect: "error", signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Pi authentication failed");
  const user = await response.json();
  if (typeof user.uid !== "string" || !user.uid || typeof user.username !== "string") throw new Error("Invalid Pi identity");
  return Object.freeze({uid:user.uid, username:user.username});
}
// Identity alone does not verify recipient wallet ownership or network.
