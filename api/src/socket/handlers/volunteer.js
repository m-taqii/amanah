import { parseCoordinates } from "../../lib/location.helper.js";
import { updateVolunteer } from "../../repositories/volunteer.repo.js";

export default function registerVolunteer(_io, socket) {
  if (socket.user?.role !== "volunteer") return;

  socket.on("volunteer:location", async (payload, callback) => {
    try {
      const coords = parseCoordinates(payload?.lat, payload?.lng);
      if (coords.error) {
        callback?.({ ok: false, error: coords.error });
        return;
      }

      await updateVolunteer(socket.user.id, {
        lat: coords.lat,
        lng: coords.lng,
        locationUpdatedAt: new Date(),
      });

      socket.data.location = coords;
      callback?.({ ok: true, ...coords });
    } catch (error) {
      console.error("Socket volunteer:location error:", error);
      callback?.({ ok: false, error: "Could not update location" });
    }
  });
}
