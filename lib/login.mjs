// Shared by the app and scripts/add-user.mjs. An ID can be an email or a short name such as "hussain".
export const LOGIN_PATTERN = /^[a-z0-9._+-]+(@[a-z0-9.-]+\.[a-z]{2,})?$/;
export const cleanLogin = (id) => String(id ?? "").trim().toLowerCase();
export const loginEmail = (id) => (id.includes("@") ? id : `${id}@apex.invalid`);

/** Makes sure the ID exists, then returns a one-time link where its owner sets the password. No email is sent. */
export async function setupLink(db, rawId, origin) {
  const login = cleanLogin(rawId);
  if (!LOGIN_PATTERN.test(login)) throw new Error("Use an email, or a name with only letters, numbers, dots and dashes.");
  const email = loginEmail(login);
  const found = await db.from("members").select("id").eq("login", login).maybeSingle();
  if (found.error) throw new Error(found.error.message);
  if (!found.data) {
    const created = await db.auth.admin.createUser({ email, email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    const added = await db.from("members").insert({ id: created.data.user.id, login });
    if (added.error) {
      await db.auth.admin.deleteUser(created.data.user.id);
      throw new Error(added.error.message);
    }
  }
  const link = await db.auth.admin.generateLink({ type: "recovery", email });
  if (link.error) throw new Error(link.error.message);
  return `${origin}/setup?token=${link.data.properties.hashed_token}`;
}
