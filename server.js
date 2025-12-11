// server.js content
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" }});

const salas = {};

function crearSala(id) {
  salas[id] = {
    jugadores: {},
    circle: { center: null, radius: 1000 },
    running: false
  };
}

io.on("connection", socket => {
  socket.on("create_room", ({ salaId, nombre }, cb) => {
    if (!salas[salaId]) crearSala(salaId);
    salas[salaId].jugadores[socket.id] = {
      id: socket.id,
      nombre,
      lat: null,
      lng: null,
      cazador: Object.keys(salas[salaId].jugadores).length === 0,
      eliminado: false
    };
    socket.join(salaId);
    cb({ salaId });
  });

  socket.on("join_room", ({ salaId, nombre }, cb) => {
    if (!salas[salaId]) return cb({ error: "Sala no existe" });
    salas[salaId].jugadores[socket.id] = {
      id: socket.id,
      nombre,
      lat: null,
      lng: null,
      cazador: false,
      eliminado: false
    };
    socket.join(salaId);
    cb({ ok: true });
  });

  socket.on("pos_update", ({ salaId, lat, lng }) => {
    const sala = salas[salaId];
    if (!sala) return;
    const j = sala.jugadores[socket.id];
    if (!j || j.eliminado) return;
    j.lat = lat;
    j.lng = lng;
    io.to(salaId).emit("state", sala);
  });

  socket.on("me_pillaron", ({ salaId }) => {
    const sala = salas[salaId];
    if (!sala) return;
    const j = sala.jugadores[socket.id];
    if (!j || j.eliminado) return;
    j.cazador = true;
    io.to(salaId).emit("player_tagged", { id: socket.id });
    io.to(salaId).emit("state", sala);
    const escapistas = Object.values(sala.jugadores).filter(p => !p.cazador && !p.eliminado);
    if (escapistas.length === 1) {
      io.to(salaId).emit("game_over", { winner: escapistas[0].id });
    }
  });

  socket.on("disconnect", () => {
    for (const salaId in salas) {
      delete salas[salaId].jugadores[socket.id];
      io.to(salaId).emit("state", salas[salaId]);
    }
  });
});

server.listen(3000, () => console.log("SERVER ON 3000"));
