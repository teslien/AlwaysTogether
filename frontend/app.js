(() => {
  const API = "/api";
  const CANVAS_W = 800;
  const CANVAS_H = 600;

  const state = {
    token: localStorage.getItem("lb_token") || null,
    user: JSON.parse(localStorage.getItem("lb_user") || "null"),
    boardCode: localStorage.getItem("lb_board") || null,
    tool: "pencil",
    color: "#1a1a1a",
    size: 5,
    drawing: false,
    currentStroke: null,
    ws: null,
    reconnectTimer: null,
    textDraft: null, // { x, y }
    strokes: [],
    moodsByUser: {},
  };

  const els = {
    authScreen: document.getElementById("auth-screen"),
    lobbyScreen: document.getElementById("lobby-screen"),
    boardScreen: document.getElementById("board-screen"),
    loginForm: document.getElementById("login-form"),
    registerForm: document.getElementById("register-form"),
    authError: document.getElementById("auth-error"),
    lobbyError: document.getElementById("lobby-error"),
    userName: document.getElementById("user-name"),
    createBoardBtn: document.getElementById("create-board-btn"),
    joinBoardBtn: document.getElementById("join-board-btn"),
    joinCode: document.getElementById("join-code"),
    logoutBtn: document.getElementById("logout-btn"),
    leaveBoardBtn: document.getElementById("leave-board-btn"),
    boardCodeLabel: document.getElementById("board-code-label"),
    copyCodeBtn: document.getElementById("copy-code-btn"),
    onlineDot: document.getElementById("online-dot"),
    onlineLabel: document.getElementById("online-label"),
    drawingHint: document.getElementById("drawing-hint"),
    brushSize: document.getElementById("brush-size"),
    sizeValue: document.getElementById("size-value"),
    clearBtn: document.getElementById("clear-btn"),
    mediaFileInput: document.getElementById("media-file-input"),
    canvas: document.getElementById("board"),
    mediaLayer: document.getElementById("media-layer"),
    textComposer: document.getElementById("text-composer"),
    textInput: document.getElementById("text-input"),
    textPlaceBtn: document.getElementById("text-place-btn"),
    textCancelBtn: document.getElementById("text-cancel-btn"),
    moodToggle: document.getElementById("mood-toggle"),
    moodMenu: document.getElementById("mood-menu"),
    myMoodEmoji: document.getElementById("my-mood-emoji"),
    myMoodText: document.getElementById("my-mood-text"),
    partnerMood: document.getElementById("partner-mood"),
    partnerMoodEmoji: document.getElementById("partner-mood-emoji"),
    partnerMoodText: document.getElementById("partner-mood-text"),
  };

  const MOODS = [
    { emoji: "💕", text: "I love you" },
    { emoji: "🥺", text: "I am missing you, babe" },
    { emoji: "💋", text: "I want you, babe" },
    { emoji: "😢", text: "I am sad without you" },
    { emoji: "😨", text: "I am scared" },
    { emoji: "🥰", text: "Thinking of you" },
    { emoji: "😩", text: "I need a hug" },
    { emoji: "🔥", text: "You make me crazy" },
    { emoji: "😴", text: "I am sleepy, goodnight" },
    { emoji: "☀️", text: "Good morning, love" },
    { emoji: "😭", text: "I am crying for you" },
    { emoji: "😤", text: "I am mad at you" },
    { emoji: "🫶", text: "I am here for you" },
    { emoji: "😳", text: "You make me shy" },
    { emoji: "🤤", text: "I am hungry… for you" },
    { emoji: "🎉", text: "I am so happy with you" },
    { emoji: "💔", text: "My heart hurts" },
    { emoji: "😌", text: "I feel calm with you" },
    { emoji: "😇", text: "You are my angel" },
    { emoji: "🫠", text: "I am melting for you" },
    { emoji: "🫣", text: "I am nervous" },
    { emoji: "😍", text: "You look so cute" },
    { emoji: "🫡", text: "Busy, but loving you" },
    { emoji: "🤒", text: "I am not feeling well" },
    { emoji: "✨", text: "I am proud of you" },
    { emoji: "💌", text: "I have something to say" },
    { emoji: "🧸", text: "I want to cuddle" },
    { emoji: "🌙", text: "Can't sleep without you" },
    { emoji: "🥹", text: "You mean everything" },
    { emoji: "💛", text: "Just checking in" },
  ];

  const HANDWRITING_FONT =
    '"Caveat", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", cursive';

  const ctx = els.canvas.getContext("2d");
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  function showError(el, message) {
    el.hidden = !message;
    el.textContent = message || "";
  }

  function setScreen(name) {
    els.authScreen.classList.toggle("hidden", name !== "auth");
    els.lobbyScreen.classList.toggle("hidden", name !== "lobby");
    els.boardScreen.classList.toggle("hidden", name !== "board");
  }

  function saveSession() {
    if (state.token) localStorage.setItem("lb_token", state.token);
    else localStorage.removeItem("lb_token");
    if (state.user) localStorage.setItem("lb_user", JSON.stringify(state.user));
    else localStorage.removeItem("lb_user");
    if (state.boardCode) localStorage.setItem("lb_board", state.boardCode);
    else localStorage.removeItem("lb_board");
  }

  async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`${API}${path}`, { ...options, headers });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const detail = data?.detail;
      const msg = typeof detail === "string" ? detail : Array.isArray(detail) ? detail[0]?.msg : "Request failed";
      throw new Error(msg || `HTTP ${res.status}`);
    }
    return data;
  }

  function canvasPoint(evt) {
    const rect = els.canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const source = evt.touches ? evt.touches[0] : evt;
    return {
      x: Math.round((source.clientX - rect.left) * scaleX),
      y: Math.round((source.clientY - rect.top) * scaleY),
    };
  }

  function paintText(stroke) {
    const text = (stroke.text || "").trimEnd();
    if (!text) return;
    const x = stroke.x ?? stroke.points?.[0]?.x ?? 0;
    const y = stroke.y ?? stroke.points?.[0]?.y ?? 0;
    const fontSize = Math.max(28, Math.min(96, (stroke.size || 10) * 5));
    const rotation = typeof stroke.rotation === "number" ? stroke.rotation : -0.04;

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = stroke.color || "#1a1a1a";
    ctx.font = `700 ${fontSize}px ${HANDWRITING_FONT}`;
    ctx.textBaseline = "top";
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const lineHeight = fontSize * 1.15;
    const maxWidth = Math.max(120, CANVAS_W - x - 24);
    const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
    let lineY = 0;

    for (const paragraph of paragraphs) {
      if (!paragraph) {
        lineY += lineHeight;
        continue;
      }
      const words = paragraph.split(/(\s+)/);
      let line = "";
      for (const word of words) {
        const test = line + word;
        if (ctx.measureText(test).width > maxWidth && line) {
          ctx.fillText(line, 0, lineY);
          lineY += lineHeight;
          line = word.trimStart();
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, 0, lineY);
        lineY += lineHeight;
      }
    }
    ctx.restore();
  }

  function paintStroke(stroke) {
    if (!stroke) return;
    if ((stroke.tool || "") === "media") {
      placeMediaOnBoard(stroke);
      return;
    }
    if ((stroke.tool || "pencil") === "text" || stroke.text) {
      paintText(stroke);
      return;
    }
    if (!stroke.points?.length) return;
    const tool = stroke.tool || "pencil";
    ctx.save();
    if (tool === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = stroke.color || "#1a1a1a";
    }
    ctx.lineWidth = stroke.size || 5;
    ctx.beginPath();
    const [first, ...rest] = stroke.points;
    ctx.moveTo(first.x, first.y);
    if (rest.length === 0) {
      ctx.lineTo(first.x + 0.1, first.y);
    } else {
      for (const p of rest) ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function clearMediaLayer() {
    if (els.mediaLayer) els.mediaLayer.innerHTML = "";
  }

  function clearCanvas() {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    clearMediaLayer();
  }

  function redrawAll(strokes) {
    state.strokes = strokes || [];
    clearCanvas();
    for (const stroke of state.strokes) paintStroke(stroke);
  }

  function rememberStroke(stroke) {
    state.strokes.push(stroke);
  }

  function placeMediaOnBoard(stroke) {
    if (!els.mediaLayer || !stroke?.url) return;
    const id = stroke.id || stroke.url;
    const existing = els.mediaLayer.querySelector(`[data-media-id="${id.replace(/"/g, "")}"]`);
    if (existing) return;

    const img = document.createElement("img");
    img.className = "board-media";
    img.dataset.mediaId = id;
    img.src = stroke.url;
    img.alt = "Pasted media";
    img.draggable = false;

    const width = stroke.width || 200;
    const height = stroke.height || 150;
    const x = stroke.x ?? 40;
    const y = stroke.y ?? 40;

    img.style.left = `${(x / CANVAS_W) * 100}%`;
    img.style.top = `${(y / CANVAS_H) * 100}%`;
    img.style.width = `${(width / CANVAS_W) * 100}%`;
    img.style.height = `${(height / CANVAS_H) * 100}%`;

    els.mediaLayer.appendChild(img);
  }

  function loadImageSize(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxW = 280;
        const maxH = 220;
        let width = img.naturalWidth || 200;
        let height = img.naturalHeight || 150;
        const scale = Math.min(1, maxW / width, maxH / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
        URL.revokeObjectURL(url);
        resolve({ width, height });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image"));
      };
      img.src = url;
    });
  }

  async function uploadMediaFile(file) {
    const form = new FormData();
    form.append("file", file, file.name || "paste.png");
    const res = await fetch(`${API}/board/${encodeURIComponent(state.boardCode)}/upload`, {
      method: "POST",
      headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
      body: form,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const detail = data?.detail;
      throw new Error(typeof detail === "string" ? detail : "Upload failed");
    }
    return data;
  }

  async function pasteMediaOnBoard(file) {
    if (!state.boardCode || !file) return;
    const { width, height } = await loadImageSize(file);
    const uploaded = await uploadMediaFile(file);
    const stroke = {
      tool: "media",
      id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      url: uploaded.url,
      x: Math.round((CANVAS_W - width) / 2),
      y: Math.round((CANVAS_H - height) / 2),
      width,
      height,
    };
    rememberStroke(stroke);
    placeMediaOnBoard(stroke);
    sendWs({ type: "draw", stroke });
  }

  function wsUrl(boardCode) {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${location.host}/ws/${encodeURIComponent(boardCode)}?token=${encodeURIComponent(state.token)}`;
  }

  function setPresence(online) {
    const connected = online > 0;
    els.onlineDot.classList.toggle("online", connected);
    els.onlineDot.classList.toggle("offline", !connected);
    if (online >= 2) els.onlineLabel.textContent = "Both online";
    else if (online === 1) els.onlineLabel.textContent = "Waiting for partner";
    else els.onlineLabel.textContent = "Offline";
  }

  function connectWs() {
    if (!state.boardCode || !state.token) return;
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const ws = new WebSocket(wsUrl(state.boardCode));
    state.ws = ws;

    ws.onopen = () => {
      setPresence(1);
    };

    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "draw" && msg.stroke) {
        rememberStroke(msg.stroke);
        paintStroke(msg.stroke);
      } else if (msg.type === "clear") {
        state.strokes = [];
        clearCanvas();
      } else if (msg.type === "presence") {
        setPresence(msg.online || 0);
      } else if (msg.type === "moods" && Array.isArray(msg.moods)) {
        applyMoods(msg.moods);
      } else if (msg.type === "mood") {
        applyMoods([msg]);
      } else if (msg.type === "drawing") {
        if (msg.active) {
          els.drawingHint.hidden = false;
          els.drawingHint.textContent = `${msg.user_name || "Partner"} is drawing…`;
        } else {
          els.drawingHint.hidden = true;
        }
      }
    };

    ws.onclose = () => {
      setPresence(0);
      state.ws = null;
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = setTimeout(connectWs, 1500);
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  function sendWs(payload) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(payload));
    }
  }

  function hideTextComposer() {
    state.textDraft = null;
    els.textComposer.classList.add("hidden");
    els.textInput.value = "";
  }

  function showTextComposer(point, clientX, clientY) {
    state.textDraft = { x: point.x, y: point.y };
    const wrap = els.canvas.closest(".canvas-wrap").getBoundingClientRect();
    const left = Math.min(Math.max(8, clientX - wrap.left), wrap.width - 160);
    const top = Math.min(Math.max(8, clientY - wrap.top), wrap.height - 120);
    els.textComposer.style.left = `${left}px`;
    els.textComposer.style.top = `${top}px`;
    els.textComposer.classList.remove("hidden");
    els.textInput.style.color = state.color;
    els.textInput.style.fontSize = `${Math.max(28, Math.min(64, state.size * 4))}px`;
    els.textInput.focus();
  }

  function placeText() {
    if (!state.textDraft) return;
    const text = els.textInput.value;
    if (!text.trim()) {
      hideTextComposer();
      return;
    }
    const stroke = {
      tool: "text",
      color: state.color,
      size: state.size,
      text,
      x: state.textDraft.x,
      y: state.textDraft.y,
      rotation: (Math.random() * 0.1) - 0.05,
      points: [{ x: state.textDraft.x, y: state.textDraft.y }],
    };
    hideTextComposer();
    rememberStroke(stroke);
    paintStroke(stroke);
    sendWs({ type: "draw", stroke });
  }

  function beginStroke(evt) {
    if (state.tool === "text") {
      evt.preventDefault();
      const point = canvasPoint(evt);
      const source = evt.touches ? evt.touches[0] : evt;
      showTextComposer(point, source.clientX, source.clientY);
      return;
    }

    evt.preventDefault();
    state.drawing = true;
    const point = canvasPoint(evt);
    state.currentStroke = {
      tool: state.tool,
      color: state.color,
      size: state.size,
      points: [point],
    };
    paintStroke({ ...state.currentStroke, points: [point, point] });
    sendWs({ type: "drawing", active: true });
  }

  function moveStroke(evt) {
    if (!state.drawing || !state.currentStroke) return;
    evt.preventDefault();
    const point = canvasPoint(evt);
    const prev = state.currentStroke.points[state.currentStroke.points.length - 1];
    state.currentStroke.points.push(point);
    paintStroke({
      ...state.currentStroke,
      points: [prev, point],
    });
  }

  function endStroke() {
    if (!state.drawing || !state.currentStroke) return;
    state.drawing = false;
    const stroke = state.currentStroke;
    state.currentStroke = null;
    rememberStroke(stroke);
    sendWs({ type: stroke.tool === "erase" ? "erase" : "draw", stroke });
    sendWs({ type: "drawing", active: false });
  }

  function updateToolCursor() {
    els.canvas.classList.toggle("tool-text", state.tool === "text");
  }

  function renderMoodMenu() {
    els.moodMenu.innerHTML = MOODS.map(
      (m, i) => `
      <button type="button" class="mood-option" role="option" data-index="${i}">
        <span class="mood-emoji">${m.emoji}</span>
        <span>${m.text}</span>
      </button>`
    ).join("");
  }

  function closeMoodMenu() {
    els.moodMenu.classList.add("hidden");
    els.moodToggle.setAttribute("aria-expanded", "false");
  }

  function toggleMoodMenu() {
    const open = els.moodMenu.classList.contains("hidden");
    els.moodMenu.classList.toggle("hidden", !open);
    els.moodToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function setMyMoodDisplay(emoji, text) {
    els.myMoodEmoji.textContent = emoji || "💛";
    els.myMoodText.textContent = text || "How are you feeling?";
  }

  function setPartnerMoodDisplay(mood) {
    if (!mood || !mood.text) {
      els.partnerMood.hidden = true;
      return;
    }
    els.partnerMood.hidden = false;
    els.partnerMoodEmoji.textContent = mood.emoji || "💛";
    els.partnerMoodText.textContent = mood.text;
    const label = els.partnerMood.querySelector(".mood-partner-label");
    if (label) label.textContent = mood.user_name || "Partner";
  }

  function applyMoods(moods) {
    for (const mood of moods) {
      if (!mood?.user_id) continue;
      state.moodsByUser[mood.user_id] = mood;
    }
    const myId = state.user?.id;
    if (myId && state.moodsByUser[myId]) {
      const mine = state.moodsByUser[myId];
      setMyMoodDisplay(mine.emoji, mine.text);
    }
    const partner = Object.values(state.moodsByUser).find((m) => m.user_id !== myId);
    setPartnerMoodDisplay(partner || null);
  }

  function selectMood(mood) {
    setMyMoodDisplay(mood.emoji, mood.text);
    if (state.user?.id) {
      state.moodsByUser[state.user.id] = {
        user_id: state.user.id,
        user_name: state.user.name,
        emoji: mood.emoji,
        text: mood.text,
      };
    }
    closeMoodMenu();
    sendWs({ type: "mood", emoji: mood.emoji, text: mood.text });
  }

  async function enterBoard(boardCode) {
    state.boardCode = boardCode;
    state.moodsByUser = {};
    saveSession();
    els.boardCodeLabel.textContent = boardCode;
    setScreen("board");
    clearCanvas();
    hideTextComposer();
    closeMoodMenu();
    setMyMoodDisplay("💛", "How are you feeling?");
    setPartnerMoodDisplay(null);

    const history = await api(`/board/${encodeURIComponent(boardCode)}/history`);
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    redrawAll(history.strokes || []);
    connectWs();
  }

  async function bootstrap() {
    if (!state.token || !state.user) {
      setScreen("auth");
      return;
    }

    try {
      const me = await api("/me");
      state.user = me;
      saveSession();
      els.userName.textContent = me.name;

      if (state.boardCode) {
        try {
          await api(`/board/${encodeURIComponent(state.boardCode)}`);
          await enterBoard(state.boardCode);
          return;
        } catch {
          state.boardCode = null;
          saveSession();
        }
      }
      setScreen("lobby");
    } catch {
      state.token = null;
      state.user = null;
      state.boardCode = null;
      saveSession();
      setScreen("auth");
    }
  }

  // Tabs
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const isLogin = tab.dataset.tab === "login";
      els.loginForm.classList.toggle("hidden", !isLogin);
      els.registerForm.classList.toggle("hidden", isLogin);
      showError(els.authError, "");
    });
  });

  els.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(els.authError, "");
    const fd = new FormData(els.loginForm);
    try {
      const data = await api("/login", {
        method: "POST",
        body: JSON.stringify({
          email: fd.get("email"),
          password: fd.get("password"),
        }),
      });
      state.token = data.access_token;
      state.user = data.user;
      saveSession();
      els.userName.textContent = data.user.name;
      setScreen("lobby");
    } catch (err) {
      showError(els.authError, err.message);
    }
  });

  els.registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(els.authError, "");
    const fd = new FormData(els.registerForm);
    try {
      const data = await api("/register", {
        method: "POST",
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          password: fd.get("password"),
        }),
      });
      state.token = data.access_token;
      state.user = data.user;
      saveSession();
      els.userName.textContent = data.user.name;
      setScreen("lobby");
    } catch (err) {
      showError(els.authError, err.message);
    }
  });

  els.createBoardBtn.addEventListener("click", async () => {
    showError(els.lobbyError, "");
    try {
      const board = await api("/board/create", { method: "POST", body: "{}" });
      await enterBoard(board.board_code);
    } catch (err) {
      showError(els.lobbyError, err.message);
    }
  });

  els.joinBoardBtn.addEventListener("click", async () => {
    showError(els.lobbyError, "");
    const code = els.joinCode.value.trim().toUpperCase();
    if (!code) {
      showError(els.lobbyError, "Enter a board code");
      return;
    }
    try {
      const board = await api("/board/join", {
        method: "POST",
        body: JSON.stringify({ board_code: code }),
      });
      await enterBoard(board.board_code);
    } catch (err) {
      showError(els.lobbyError, err.message);
    }
  });

  els.logoutBtn.addEventListener("click", async () => {
    try {
      await api("/logout", { method: "POST", body: "{}" });
    } catch {
      /* ignore */
    }
    if (state.ws) state.ws.close();
    state.token = null;
    state.user = null;
    state.boardCode = null;
    saveSession();
    setScreen("auth");
  });

  els.leaveBoardBtn.addEventListener("click", () => {
    if (state.ws) {
      state.ws.onclose = null;
      state.ws.close();
      state.ws = null;
    }
    clearTimeout(state.reconnectTimer);
    hideTextComposer();
    state.boardCode = null;
    saveSession();
    setScreen("lobby");
  });

  els.copyCodeBtn.addEventListener("click", async () => {
    if (!state.boardCode) return;
    try {
      await navigator.clipboard.writeText(state.boardCode);
      els.copyCodeBtn.textContent = "Copied";
      setTimeout(() => {
        els.copyCodeBtn.textContent = "Copy";
      }, 1200);
    } catch {
      /* ignore */
    }
  });

  document.querySelectorAll(".tool").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tool").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.tool = btn.dataset.tool;
      updateToolCursor();
      if (state.tool === "text") {
        state.size = 10;
        els.brushSize.value = "10";
        els.sizeValue.textContent = "10";
      } else if (state.tool === "erase") {
        const maxSize = Number(els.brushSize.max) || 32;
        state.size = maxSize;
        els.brushSize.value = String(maxSize);
        els.sizeValue.textContent = String(maxSize);
      }
      if (state.tool !== "text") hideTextComposer();
    });
  });

  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".swatch").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.color = btn.dataset.color;
      if (state.tool === "text") {
        els.textInput.style.color = state.color;
      }
    });
  });

  els.brushSize.addEventListener("input", () => {
    state.size = Number(els.brushSize.value);
    els.sizeValue.textContent = String(state.size);
    if (state.tool === "text" && !els.textComposer.classList.contains("hidden")) {
      els.textInput.style.fontSize = `${Math.max(28, Math.min(64, state.size * 4))}px`;
    }
  });

  els.clearBtn.addEventListener("click", () => {
    if (!confirm("Clear the board for both of you?")) return;
    hideTextComposer();
    state.strokes = [];
    clearCanvas();
    sendWs({ type: "clear" });
  });

  els.textPlaceBtn.addEventListener("click", placeText);
  els.textCancelBtn.addEventListener("click", hideTextComposer);

  els.textInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      placeText();
    } else if (e.key === "Escape") {
      e.preventDefault();
      hideTextComposer();
    }
  });

  els.canvas.addEventListener("mousedown", beginStroke);
  els.canvas.addEventListener("mousemove", moveStroke);
  window.addEventListener("mouseup", endStroke);

  els.canvas.addEventListener("touchstart", beginStroke, { passive: false });
  els.canvas.addEventListener("touchmove", moveStroke, { passive: false });
  els.canvas.addEventListener("touchend", endStroke);
  els.canvas.addEventListener("touchcancel", endStroke);

  updateToolCursor();
  renderMoodMenu();

  els.moodToggle.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleMoodMenu();
  });

  // pointerdown fires before document click, so selection always registers
  els.moodMenu.addEventListener("pointerdown", (e) => {
    const option = e.target.closest(".mood-option");
    if (!option) return;
    e.preventDefault();
    e.stopPropagation();
    const mood = MOODS[Number(option.dataset.index)];
    if (mood) selectMood(mood);
  });

  document.addEventListener("pointerdown", (e) => {
    if (els.moodMenu.classList.contains("hidden")) return;
    if (!e.target.closest(".mood-mine")) closeMoodMenu();
  });

  window.addEventListener("paste", async (e) => {
    if (!state.boardCode || els.boardScreen.classList.contains("hidden")) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    const items = e.clipboardData?.items;
    if (!items) return;

    let file = null;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        file = item.getAsFile();
        break;
      }
    }
    if (!file) return;

    e.preventDefault();
    try {
      await pasteMediaOnBoard(file);
    } catch (err) {
      alert(err.message || "Could not paste image");
    }
  });

  els.mediaFileInput?.addEventListener("change", async () => {
    const file = els.mediaFileInput.files?.[0];
    els.mediaFileInput.value = "";
    if (!file) return;
    try {
      await pasteMediaOnBoard(file);
    } catch (err) {
      alert(err.message || "Could not add image");
    }
  });

  bootstrap();
})();
