# persimmon studio

the website for persimmon studio. the page lives in `public/` (`index.html`, `logo.svg`, case study images in `img/work/`). `server.js` is a tiny node server with no dependencies: it serves `public/` and sends the contact form through [resend](https://resend.com) at `POST /api/contact`.

## hosting (coolify)
use the **dockerfile** build pack. the app listens on port **3000**.

environment variables:

| name | what |
| --- | --- |
| `RESEND_API_KEY` | your resend api key (keep it secret, set it in coolify only) |
| `CONTACT_TO` | inbox that gets the messages (comma separate for more than one) |
| `CONTACT_FROM` | sender, e.g. `persimmon studio <hello@thepersimmon.studio>`. defaults to resend's test sender `onboarding@resend.dev`, which only delivers to the email on your resend account |

replies go straight to whoever filled in the form (reply-to is set to their email).

the form has basic checks, a hidden honeypot field for bots, and a limit of 5 sends per visitor every 10 minutes.

## run locally
```
RESEND_API_KEY=re_xxx CONTACT_TO=you@example.com node server.js
```
then open http://localhost:3000.

## to do
- verify thepersimmon.studio in resend, then set `CONTACT_FROM` to an address on it.
- point thepersimmon.studio at the coolify app once the domain is bought.
