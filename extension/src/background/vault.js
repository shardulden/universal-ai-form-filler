// Only a rotating refresh token is persisted on a trusted computer. The
// non-exportable wrapping key is local to this extension installation.
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("filler-session", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("keys");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function key(value) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("keys", "readwrite"),
        store = tx.objectStore("keys");
      const request =
        value === null
          ? store.delete("refresh")
          : value
            ? store.put(value, "refresh")
            : store.get("refresh");
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function remember(token, origin) {
  const wrapping =
    (await key()) ||
    (await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ]));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(origin) },
    wrapping,
    new TextEncoder().encode(token),
  );
  await key(wrapping);
  await chrome.storage.local.set({
    sealed: { iv: [...iv], data: [...new Uint8Array(cipher)] },
  });
}
export async function restore(sealed, origin) {
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(sealed.iv),
      additionalData: new TextEncoder().encode(origin),
    },
    await key(),
    new Uint8Array(sealed.data),
  );
  return new TextDecoder().decode(plain);
}
export async function forget() {
  await chrome.storage.local.remove("sealed");
  await key(null);
}
