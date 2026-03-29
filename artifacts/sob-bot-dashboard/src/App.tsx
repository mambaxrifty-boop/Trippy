function App() {
  return (
    <div style={{
      minHeight: "100vh",
      background: "#1a1a2e",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "system-ui, sans-serif",
      color: "white",
      padding: "2rem",
    }}>
      <div style={{ textAlign: "center", maxWidth: 480 }}>
        <div style={{ fontSize: 72, marginBottom: 16 }}>😭</div>
        <h1 style={{ fontSize: 32, fontWeight: 700, margin: "0 0 8px" }}>Sob Bot</h1>
        <p style={{ color: "#a0a0c0", fontSize: 16, marginBottom: 32 }}>
          Tracking the tears of your Discord server, one sob at a time.
        </p>
        <div style={{
          background: "#16213e",
          border: "1px solid #2a2a5a",
          borderRadius: 12,
          padding: "24px",
          textAlign: "left",
        }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: "#7070a0", marginTop: 0, marginBottom: 16, textTransform: "uppercase", letterSpacing: 1 }}>Commands</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[
              { cmd: "!sobs", desc: "Check your own sob count" },
              { cmd: "!sobs @user", desc: "Check someone else's sob count" },
              { cmd: "!leaderboard", desc: "See the top 10 most sobbed" },
              { cmd: "!lb", desc: "Shortcut for leaderboard" },
            ].map(({ cmd, desc }) => (
              <div key={cmd} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <code style={{
                  background: "#0f0f23",
                  border: "1px solid #2a2a5a",
                  borderRadius: 6,
                  padding: "4px 10px",
                  fontSize: 13,
                  fontFamily: "monospace",
                  color: "#a78bfa",
                  whiteSpace: "nowrap",
                }}>{cmd}</code>
                <span style={{ color: "#c0c0e0", fontSize: 14 }}>{desc}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 20, paddingTop: 20, borderTop: "1px solid #2a2a5a", color: "#7070a0", fontSize: 13 }}>
            React 😭 to any message to add a sob to that person's count.
          </div>
        </div>
        <div style={{ marginTop: 16, display: "inline-flex", alignItems: "center", gap: 8, background: "#0d2a1a", border: "1px solid #1a5a2a", borderRadius: 20, padding: "6px 14px", fontSize: 13, color: "#4ade80" }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#4ade80", display: "inline-block" }}></span>
          Bot is online
        </div>
      </div>
    </div>
  );
}

export default App;
