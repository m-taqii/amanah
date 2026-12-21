# Amanah Mobile App

The Expo and React Native app serves food donors and organization-managed volunteers. Donors publish surplus food; volunteers browse and claim available listings, then complete pickup verification and distribution.

## Current Features

- Donor registration, login, profile management, and donation create/edit/delete.
- Food photo selection from the camera or photo library.
- Volunteer login using credentials issued by an organization in the web portal.
- Available-donation browsing, claiming, pickup OTP verification, food inspection, and delivery status.
- Volunteer feed loads available donations within 5 km through the REST API; claimed donations remain available in the volunteer's claims list.
- Volunteer claims are fetched when the Claims tab is opened, not during app startup. Claims appear as cards grouped into Active, Delivered, and Rejected; selecting a card opens pickup details and OTP actions.
- The app requests foreground location to record a volunteer's current coordinates and to attach coordinates when a donor creates a listing.

## Live and Nearby Donations

Live event delivery and 5 km filtering of the volunteer feed are connected:

1. **Nearby live events:** The app connects to Socket.IO as an authenticated volunteer. The API sends `donation:new` only to connected, verified, unblocked volunteers whose recorded location is no more than six hours old and within 5 km of the donation coordinates.
2. **Filtered volunteer feed:** The event contains only a donation ID, so the app refreshes through `GET /donations`. For a volunteer, that endpoint returns only available donations within 5 km of the volunteer's recorded coordinates. Donor and organization requests still receive the general feed.
3. **Location required:** The app records the volunteer's foreground location before its initial feed load. If no coordinates are available, the feed request asks the volunteer to enable location and retry.

Donation coordinates currently come from the donor device's foreground location and may not identify the actual pickup point. Handling denied volunteer location and confirming pickup coordinates remain follow-up work. Live events are for connected foreground clients; push notifications for background or closed apps are not implemented.

## Run Locally

Requirements: Node.js 20+, the API and PostgreSQL running, and Expo Go or a development build.

```bash
npm install
```

Create `mobile/.env` and set the API URL reachable from the device:

```env
# Android emulator
EXPO_PUBLIC_API_URL=http://10.0.2.2:5000

# Physical device on the same Wi-Fi
# EXPO_PUBLIC_API_URL=http://YOUR_LOCAL_IP:5000
```

Start Expo:

```bash
npx expo start
```

Useful checks:

```bash
npm run lint
npx tsc --noEmit
```

## Project Layout

- `src/app/` — Expo Router entry points.
- `src/components/screens/` — donor and volunteer screens.
- `src/context/AppContext.tsx` — session, donation-feed, and rescue state.
- `src/lib/api.ts` — REST API client.
- `src/lib/getLocation.ts` — foreground coordinate acquisition.
- `src/lib/notifications.ts` — authenticated Socket.IO connection and donation event listener.

For the full platform overview and API setup, see the [repository README](../README.md) and [API README](../api/README.md).
