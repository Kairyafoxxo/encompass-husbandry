# Turning on partner sync (one time, about 10 minutes)

Everything here is on Supabase's free plan. You only do this once.

Your project: https://supabase.com/dashboard/project/kajttryekbovpkezcpzi

## 1. Create the tables and security rules

1. Open [`schema.sql`](./schema.sql) on GitHub and press the **Copy raw file** button (two overlapping squares, top right of the file).
2. In Supabase, open **SQL Editor** in the left sidebar, then **New query**.
3. Paste, then press **Run** (bottom right).
4. You should see **Success. No rows returned**. It is safe to run again later if a new version of the file comes out.

If Supabase warns that the query has "destructive operations", that is the `drop policy if exists` lines, which only replace the rules this same file made. Choose **Run this query**.

## 2. Tell Supabase where the app lives

**Authentication > URL Configuration**

- **Site URL**: `https://kairyafoxxo.github.io/encompass-husbandry/`
- **Redirect URLs**, press **Add URL** for each:
  - `https://kairyafoxxo.github.io/encompass-husbandry/**`
  - `http://localhost:5173/**` (only for testing on a computer)

Press **Save**.

## 3. Put a sign-in code in the email

The installed app on a phone can't receive the email link (the link opens the browser instead), so the email
should also show a code you can type in.

**Authentication > Emails > Templates > Magic Link**, replace the message body with:

```html
<h2>Sign in to Encompass Husbandry</h2>
<p><a href="{{ .ConfirmationURL }}">Tap here to sign in</a></p>
<p>Or type this code in the app: <strong>{{ .Token }}</strong></p>
```

Press **Save**. Do the same for the **Confirm signup** template (it's the email a brand-new person gets the first time).

Note: Supabase's built-in email only sends a few emails per hour. That's plenty for two people,
but if a sign-in email doesn't arrive, wait a bit before asking for another.

## 4. Google sign-in (optional, can wait)

Email sign-in works without this.

1. Go to https://console.cloud.google.com, create a project (any name, e.g. "Encompass").
2. **APIs & Services > OAuth consent screen**: choose **External**, app name "Encompass Husbandry", your email for support and developer contact. Save.
   Under **Audience** (or **Test users**), add your email and your partner's email.
3. **APIs & Services > Credentials > Create credentials > OAuth client ID**
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://kairyafoxxo.github.io`
   - Authorized redirect URIs: `https://kajttryekbovpkezcpzi.supabase.co/auth/v1/callback`
   - Press **Create** and keep the Client ID and Client secret open.
4. Back in Supabase: **Authentication > Sign In / Providers > Google**. Turn it on, paste the Client ID and
   Client secret, press **Save**.

## 5. Use it

1. Open the app, go to **Settings > Sync with your partner**, and sign in.
2. Choose **Start a new collection**. Everything already on your phone uploads once.
3. Press **Invite your partner** and send them the link. It works once, for 7 days.
4. Your partner opens the link, signs in, and is in.

## Good to know

- **Offline**: logging works with no signal. Changes wait on the phone and upload when it's back online.
- **Two edits to the same thing**: the one saved last wins. Log entries never clash, since each is its own record.
- **Free plan pause**: Supabase pauses a free project after 7 days with nobody using it. Daily use keeps it
  awake. If it ever pauses, press **Restore** on the project page; nothing is lost, and the phones keep working offline meanwhile.
- **Free plan limits**: 500 MB database and 1 GB of photo storage. Photos are shrunk to about 60 KB each,
  so that is roughly 15,000 animal photos.
