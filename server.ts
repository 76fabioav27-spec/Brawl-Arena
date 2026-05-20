import express from "express";
import path from "path";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Store rooms and player states
  const rooms: Record<string, any> = {};

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-room", ({ roomId, playerData }) => {
      socket.join(roomId);
      
      if (!rooms[roomId]) {
        rooms[roomId] = {
          players: {},
          gameStarted: false,
        };
      }

      rooms[roomId].players[socket.id] = {
        ...playerData,
        id: socket.id,
      };

      // Broadcast to others in room that a new player joined
      socket.to(roomId).emit("player-joined", rooms[roomId].players[socket.id]);
      
      // Send the current list of players to the new joiner
      socket.emit("room-state", rooms[roomId]);

      console.log(`User ${socket.id} joined room ${roomId}`);
    });

    socket.on("update-player", ({ roomId, playerData }) => {
      if (rooms[roomId] && rooms[roomId].players[socket.id]) {
        rooms[roomId].players[socket.id] = {
          ...rooms[roomId].players[socket.id],
          ...playerData,
        };
        socket.to(roomId).emit("player-updated", rooms[roomId].players[socket.id]);
      }
    });

    socket.on("shoot", ({ roomId, shootData }) => {
      socket.to(roomId).emit("player-shot", {
        playerId: socket.id,
        ...shootData,
      });
    });

    socket.on("damage", ({ roomId, targetId, damage }) => {
        socket.to(roomId).emit("player-damaged", {
            targetId,
            damage
        });
    });

    socket.on("chat-message", ({ roomId, message }) => {
        const playerName = rooms[roomId]?.players[socket.id]?.displayName || "Anonymous";
        io.to(roomId).emit("new-chat-message", {
            id: Date.now().toString(),
            sender: playerName,
            text: message,
            timestamp: new Date().toLocaleTimeString()
        });
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id]) {
          delete rooms[roomId].players[socket.id];
          socket.to(roomId).emit("player-left", socket.id);
          
          if (Object.keys(rooms[roomId].players).length === 0) {
            delete rooms[roomId];
          }
        }
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
