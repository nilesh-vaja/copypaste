# CopyPaste

Send text, photos and videos from one device to another with a 4-character code. No account needed.

**Live site:** https://copypaste-0s5h.onrender.com/

## How it works

1. Open the site and choose **Text** or **Photo / video**.
2. Press **Get code**.
3. On the other device, open **Receive** and type the code.

## Features

- Text, image and video transfer (media up to 10 MB)
- Items expire after 15 minutes
- Optional "burn after first read"
- QR code to open the site on another device

## Tech stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js (built-in `http` module)
- Hosting: Render

## Run locally

Needs Node.js 18 or later.

```bash
npm start
```

Then open http://localhost:3000.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/paste` | Store text or media and get a code |
| GET | `/api/paste?code=XXXX` | Retrieve an item by its code |

## Limitations

- Items are kept in server memory, so a restart clears them.
- No login, rate limiting or end-to-end encryption. Do not use it for private data.

## Future scope

Longer secure codes, rate limiting, password protection and upload progress.

---

Semester 5 minor project, Diploma in Computer Engineering, Christ Polytechnic Institute, Rajkot.
By Nilesh Vaja. Guide: Ms. Usha Parmar.
