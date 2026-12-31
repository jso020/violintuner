// Cat Chess: an easter egg hidden in the frequency lab (tap the wheel three times).
// You play the cream cats against the computer's black cats. The computer is a
// small built-in engine (alpha-beta search), so the game works offline.
(function () {
    'use strict';

    // ---------- 1. CHESS RULES ----------
    // Board: array of 64 squares, index 0 = a8, 63 = h1. Pieces are strings
    // like 'wp' (white pawn) or 'bk' (black king); empty squares are null.
    const rowOf = (sq) => sq >> 3;
    const colOf = (sq) => sq & 7;
    const at = (r, c) => r * 8 + c;
    const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const other = (color) => (color === 'w' ? 'b' : 'w');

    const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

    function initialState() {
        const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
        const board = new Array(64).fill(null);
        for (let c = 0; c < 8; c++) {
            board[at(0, c)] = 'b' + back[c];
            board[at(1, c)] = 'bp';
            board[at(6, c)] = 'wp';
            board[at(7, c)] = 'w' + back[c];
        }
        return { board, turn: 'w', castling: { wK: true, wQ: true, bK: true, bQ: true }, ep: -1 };
    }

    // Is square sq attacked by any piece of color `by`?
    function isAttacked(board, sq, by) {
        const r = rowOf(sq), c = colOf(sq);
        const pawnRow = by === 'w' ? r + 1 : r - 1;   // white pawns attack upwards
        for (const dc of [-1, 1]) {
            if (onBoard(pawnRow, c + dc) && board[at(pawnRow, c + dc)] === by + 'p') return true;
        }
        for (const [dr, dc] of KNIGHT_STEPS) {
            if (onBoard(r + dr, c + dc) && board[at(r + dr, c + dc)] === by + 'n') return true;
        }
        for (const [dr, dc] of KING_STEPS) {
            if (onBoard(r + dr, c + dc) && board[at(r + dr, c + dc)] === by + 'k') return true;
        }
        const slide = (dirs, types) => {
            for (const [dr, dc] of dirs) {
                let rr = r + dr, cc = c + dc;
                while (onBoard(rr, cc)) {
                    const p = board[at(rr, cc)];
                    if (p) {
                        if (p[0] === by && types.includes(p[1])) return true;
                        break;
                    }
                    rr += dr; cc += dc;
                }
            }
            return false;
        };
        return slide(ROOK_DIRS, 'rq') || slide(BISHOP_DIRS, 'bq');
    }

    function kingSquare(board, color) { return board.indexOf(color + 'k'); }

    function inCheck(state, color) {
        return isAttacked(state.board, kingSquare(state.board, color), other(color));
    }

    // All moves that follow the piece rules, ignoring whether the king is left in check
    function pseudoMoves(state) {
        const { board, turn } = state;
        const moves = [];
        const add = (from, to, extra) => moves.push(Object.assign({ from, to, piece: board[from], captured: board[to] }, extra));

        for (let sq = 0; sq < 64; sq++) {
            const p = board[sq];
            if (!p || p[0] !== turn) continue;
            const r = rowOf(sq), c = colOf(sq), type = p[1];

            if (type === 'p') {
                const dir = turn === 'w' ? -1 : 1;
                const startRow = turn === 'w' ? 6 : 1;
                const lastRow = turn === 'w' ? 0 : 7;
                const r1 = r + dir;
                if (onBoard(r1, c) && !board[at(r1, c)]) {
                    add(sq, at(r1, c), r1 === lastRow ? { promo: 'q' } : {});
                    if (r === startRow && !board[at(r + 2 * dir, c)]) add(sq, at(r + 2 * dir, c), { double: true });
                }
                for (const dc of [-1, 1]) {
                    if (!onBoard(r1, c + dc)) continue;
                    const target = at(r1, c + dc);
                    const victim = board[target];
                    if (victim && victim[0] !== turn) add(sq, target, r1 === lastRow ? { promo: 'q' } : {});
                    else if (target === state.ep) add(sq, target, { ep: true, captured: other(turn) + 'p' });
                }
            } else if (type === 'n' || type === 'k') {
                for (const [dr, dc] of (type === 'n' ? KNIGHT_STEPS : KING_STEPS)) {
                    if (!onBoard(r + dr, c + dc)) continue;
                    const target = board[at(r + dr, c + dc)];
                    if (!target || target[0] !== turn) add(sq, at(r + dr, c + dc));
                }
                if (type === 'k') addCastling(state, sq, add);
            } else {
                const dirs = type === 'r' ? ROOK_DIRS : type === 'b' ? BISHOP_DIRS : ROOK_DIRS.concat(BISHOP_DIRS);
                for (const [dr, dc] of dirs) {
                    let rr = r + dr, cc = c + dc;
                    while (onBoard(rr, cc)) {
                        const target = board[at(rr, cc)];
                        if (target) {
                            if (target[0] !== turn) add(sq, at(rr, cc));
                            break;
                        }
                        add(sq, at(rr, cc));
                        rr += dr; cc += dc;
                    }
                }
            }
        }
        return moves;
    }

    function addCastling(state, sq, add) {
        const { board, turn, castling } = state;
        const row = turn === 'w' ? 7 : 0;
        const enemy = other(turn);
        if (sq !== at(row, 4) || isAttacked(board, sq, enemy)) return;
        if (castling[turn + 'K'] && board[at(row, 7)] === turn + 'r' &&
            !board[at(row, 5)] && !board[at(row, 6)] &&
            !isAttacked(board, at(row, 5), enemy) && !isAttacked(board, at(row, 6), enemy)) {
            add(sq, at(row, 6), { castle: 'K' });
        }
        if (castling[turn + 'Q'] && board[at(row, 0)] === turn + 'r' &&
            !board[at(row, 1)] && !board[at(row, 2)] && !board[at(row, 3)] &&
            !isAttacked(board, at(row, 3), enemy) && !isAttacked(board, at(row, 2), enemy)) {
            add(sq, at(row, 2), { castle: 'Q' });
        }
    }

    function makeMove(state, m) {
        const board = state.board.slice();
        const color = state.turn;
        board[m.to] = m.promo ? color + m.promo : board[m.from];
        board[m.from] = null;
        if (m.ep) board[at(rowOf(m.from), colOf(m.to))] = null;
        if (m.castle) {
            const row = rowOf(m.from);
            const [rf, rt] = m.castle === 'K' ? [7, 5] : [0, 3];
            board[at(row, rt)] = board[at(row, rf)];
            board[at(row, rf)] = null;
        }
        const castling = Object.assign({}, state.castling);
        if (m.piece[1] === 'k') { castling[color + 'K'] = false; castling[color + 'Q'] = false; }
        // A rook leaving or being captured on its corner ends that castling right
        for (const [sq, right] of [[63, 'wK'], [56, 'wQ'], [7, 'bK'], [0, 'bQ']]) {
            if (m.from === sq || m.to === sq) castling[right] = false;
        }
        const ep = m.double ? (m.from + m.to) / 2 : -1;
        return { board, turn: other(color), castling, ep };
    }

    function legalMoves(state) {
        return pseudoMoves(state).filter((m) => !inCheck(makeMove(state, m), state.turn));
    }

    function onlyKingsLeft(board) {
        return board.every((p) => !p || p[1] === 'k');
    }

    // ---------- 2. THE COMPUTER PLAYER ----------
    const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const PAWN_TABLE = [
        0, 0, 0, 0, 0, 0, 0, 0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
        5, 5, 10, 25, 25, 10, 5, 5,
        0, 0, 0, 20, 20, 0, 0, 0,
        5, -5, -10, 0, 0, -10, -5, 5,
        5, 10, 10, -20, -20, 10, 10, 5,
        0, 0, 0, 0, 0, 0, 0, 0];
    const KNIGHT_TABLE = [
        -50, -40, -30, -30, -30, -30, -40, -50,
        -40, -20, 0, 0, 0, 0, -20, -40,
        -30, 0, 10, 15, 15, 10, 0, -30,
        -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30,
        -30, 5, 10, 15, 15, 10, 5, -30,
        -40, -20, 0, 5, 5, 0, -20, -40,
        -50, -40, -30, -30, -30, -30, -40, -50];
    const KING_TABLE = [
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -20, -30, -30, -40, -40, -30, -30, -20,
        -10, -20, -20, -20, -20, -20, -20, -10,
        20, 20, 0, 0, 0, 0, 20, 20,
        20, 30, 10, 0, 0, 10, 30, 20];
    const centrality = (sq) => (3.5 - Math.abs(rowOf(sq) - 3.5)) + (3.5 - Math.abs(colOf(sq) - 3.5));

    // Score from white's point of view
    function evaluate(board) {
        let score = 0;
        for (let sq = 0; sq < 64; sq++) {
            const p = board[sq];
            if (!p) continue;
            const t = p[1];
            const idx = p[0] === 'w' ? sq : sq ^ 56;   // mirror the tables for black
            let s = VALUE[t];
            if (t === 'p') s += PAWN_TABLE[idx];
            else if (t === 'n') s += KNIGHT_TABLE[idx];
            else if (t === 'k') s += KING_TABLE[idx];
            else if (t === 'b') s += centrality(sq) * 4;
            else if (t === 'q') s += centrality(sq) * 2;
            score += p[0] === 'w' ? s : -s;
        }
        return score;
    }

    const MATE = 100000;

    function orderMoves(moves) {
        const key = (m) => (m.captured ? VALUE[m.captured[1]] * 10 - VALUE[m.piece[1]] + 1000 : 0) + (m.promo ? 800 : 0);
        return moves.sort((a, b) => key(b) - key(a));
    }

    // Keep looking at captures so the engine doesn't stop in the middle of a trade
    function quiesce(state, alpha, beta, depth) {
        const stand = evaluate(state.board) * (state.turn === 'w' ? 1 : -1);
        if (stand >= beta) return beta;
        if (stand > alpha) alpha = stand;
        if (depth === 0) return alpha;
        const captures = orderMoves(pseudoMoves(state).filter((m) => m.captured));
        for (const m of captures) {
            const next = makeMove(state, m);
            if (inCheck(next, state.turn)) continue;
            const score = -quiesce(next, -beta, -alpha, depth - 1);
            if (score >= beta) return beta;
            if (score > alpha) alpha = score;
        }
        return alpha;
    }

    function negamax(state, depth, alpha, beta, ply, useQuiesce) {
        const moves = legalMoves(state);
        if (moves.length === 0) return inCheck(state, state.turn) ? -MATE + ply : 0;
        if (depth === 0) {
            return useQuiesce ? quiesce(state, alpha, beta, 4) : evaluate(state.board) * (state.turn === 'w' ? 1 : -1);
        }
        let best = -Infinity;
        for (const m of orderMoves(moves)) {
            const score = -negamax(makeMove(state, m), depth - 1, -beta, -alpha, ply + 1, useQuiesce);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (alpha >= beta) break;
        }
        return best;
    }

    const LEVELS = {
        easy: { depth: 1, quiesce: false, noise: 80 },
        normal: { depth: 2, quiesce: true, noise: 12 },
        hard: { depth: 3, quiesce: true, noise: 3 }
    };

    function pickMove(state, levelName) {
        const level = LEVELS[levelName] || LEVELS.normal;
        let best = null, bestScore = -Infinity;
        for (const m of orderMoves(legalMoves(state))) {
            const score = -negamax(makeMove(state, m), level.depth - 1, -Infinity, Infinity, 1, level.quiesce) +
                (Math.random() - 0.5) * level.noise;   // a little randomness so games differ
            if (score > bestScore) { bestScore = score; best = m; }
        }
        return best;
    }

    // ---------- 3. THE CATS ----------
    const SYMBOLS = { w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }, b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } };
    const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
    const COATS = {
        w: { fur: '#f6eee2', far: '#e2d6c4', line: '#8a7560', patch: '#e9a85b', eye: '#3d8f5a', collar: '#e74c3c' },
        b: { fur: '#33333d', far: '#24242c', line: '#0c0c10', patch: '#44444f', eye: '#a6e35b', collar: '#03dac6' }
    };

    // Hats sit between the ears (head centre is at 72,46)
    const HATS = {
        k: '<path d="M64 33 L64 22 L68 27 L72 18 L76 27 L80 22 L80 33 Z" fill="#f5c542" stroke="#a67c00" stroke-width="1.2"/><circle cx="72" cy="29" r="1.8" fill="#e74c3c"/>',
        q: '<path d="M64 33 Q72 21 80 33 Z" fill="#f5c542" stroke="#a67c00" stroke-width="1.2"/><circle cx="72" cy="27" r="2.6" fill="#ff6fb5"/><circle cx="67.5" cy="30" r="1.2" fill="#fff"/><circle cx="76.5" cy="30" r="1.2" fill="#fff"/>',
        r: '<path d="M65 34 V21 H68 V24 H70.5 V21 H73.5 V24 H76 V21 H79 V34 Z" fill="#a3a8b0" stroke="#5b6068" stroke-width="1.2"/><rect x="70.5" y="28" width="3" height="6" fill="#5b6068"/>',
        b: '<path d="M66 34 Q65 22 72 14 Q79 22 78 34 Z" fill="#f3f0ea" stroke="#8a7560" stroke-width="1.2"/><path d="M72 19 V31 M69 24 H75" stroke="#d4a017" stroke-width="1.6"/>',
        n: '<path d="M61 37 Q72 22 85 37 Z" fill="#b8bec6" stroke="#5b6068" stroke-width="1.2"/><path d="M73 26 Q70 12 80 10 Q76 18 79 25 Z" fill="#e74c3c"/>',
        p: ''
    };

    function catSVG(piece) {
        const color = piece[0], type = piece[1], k = COATS[color];
        const leg = (x, cls, fill) => `<rect class="leg ${cls}" x="${x}" y="66" width="7" height="20" rx="3.5" fill="${fill}" stroke="${k.line}" stroke-width="1.2"/>`;
        return `<svg class="cat" viewBox="0 0 100 100" aria-hidden="true">
  <ellipse cx="48" cy="88" rx="26" ry="4" fill="rgba(0,0,0,0.25)"/>
  <g class="bob">
    <g class="tail">
      <path d="M26 63 C 13 59, 9 47, 13 35 C 15 29, 20 27, 22 31" fill="none" stroke="${k.line}" stroke-width="8" stroke-linecap="round"/>
      <path d="M26 63 C 13 59, 9 47, 13 35 C 15 29, 20 27, 22 31" fill="none" stroke="${k.fur}" stroke-width="5.5" stroke-linecap="round"/>
    </g>
    ${leg(34, 'b', k.far)}${leg(59, 'a', k.far)}
    <ellipse cx="47" cy="62" rx="24" ry="13" fill="${k.fur}" stroke="${k.line}" stroke-width="1.4"/>
    <ellipse cx="40" cy="56" rx="11" ry="6" fill="${k.patch}" opacity="0.85"/>
    ${leg(28, 'a', k.fur)}${leg(63, 'b', k.fur)}
    <g class="head">
      <polygon class="ear" points="60,40 62,25 69,34" fill="${k.fur}" stroke="${k.line}" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="62,37 63,29 67,34" fill="#f2a5b8"/>
      <polygon class="ear" points="75,33 82,24 84,40" fill="${k.fur}" stroke="${k.line}" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="77,33 81,28 82,37" fill="#f2a5b8"/>
      <circle cx="72" cy="46" r="14" fill="${k.fur}" stroke="${k.line}" stroke-width="1.4"/>
      <ellipse class="eye" cx="77" cy="43" rx="2.4" ry="3.2" fill="${k.eye}"/>
      <circle cx="77.6" cy="42" r="0.9" fill="#fff"/>
      <path d="M84 47 l2.6 -1.2 l-0.4 2.8 z" fill="#f28aa5"/>
      <path d="M85 50 q-2 2.5 -4.5 1" fill="none" stroke="${k.line}" stroke-width="1"/>
      <path d="M80 48 L95 45 M80 50 L95 51" stroke="${color === 'w' ? '#8a7560' : '#bbb'}" stroke-width="0.7"/>
      <g transform="translate(72 34) scale(1.35) translate(-72 -34)">${HATS[type]}</g>
    </g>
    <path d="M60 54 Q64 61 71 59" fill="none" stroke="${k.collar}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="66" cy="62" r="5.2" fill="#f5c542" stroke="#a67c00" stroke-width="0.8"/>
    <text x="66" y="64.6" font-size="7" text-anchor="middle" fill="#222">${SYMBOLS[color][type]}</text>
  </g>
</svg>`;
    }

    const CSS = `
#catChess { display:none; position:fixed; inset:0; z-index:20; background:rgba(0,0,0,0.85); overflow-y:auto; justify-content:center; align-items:flex-start; padding:16px 0; }
#catChess.open { display:flex; }
#catChess .cc-sheet { background:#1e1e1e; border:2px solid #bb86fc; border-radius:20px; width:94%; max-width:440px; box-sizing:border-box; padding:16px; text-align:center; position:relative; }
#catChess h2 { margin:0 0 4px; color:#bb86fc; font-size:22px; }
#catChess .cc-close { position:absolute; top:10px; right:10px; background:#333; color:#fff; border:none; border-radius:50%; width:36px; height:36px; font-size:18px; cursor:pointer; }
#catChess .cc-status { min-height:24px; margin:6px 0 10px; font-weight:bold; color:#ddd; }
#catChess .cc-board { position:relative; width:100%; aspect-ratio:1; border-radius:10px; overflow:hidden; touch-action:manipulation; cursor:pointer; box-shadow:0 8px 20px rgba(0,0,0,0.6); }
#catChess .cc-squares { position:absolute; inset:0; display:grid; grid-template-columns:repeat(8,1fr); grid-template-rows:repeat(8,1fr); }
#catChess .cc-sq { position:relative; }
#catChess .cc-sq.light { background:#d9cdea; }
#catChess .cc-sq.dark { background:#8f74b8; }
#catChess .cc-sq.last { box-shadow:inset 0 0 0 100px rgba(245,197,66,0.35); }
#catChess .cc-sq.sel { box-shadow:inset 0 0 0 3px #03dac6, inset 0 0 0 100px rgba(3,218,198,0.25); }
#catChess .cc-sq.dot::after { content:''; position:absolute; left:50%; top:50%; width:26%; height:26%; margin:-13% 0 0 -13%; border-radius:50%; background:rgba(18,18,18,0.35); }
#catChess .cc-sq.hit::after { content:''; position:absolute; inset:4%; border-radius:50%; border:4px solid rgba(231,76,60,0.6); }
#catChess .cc-piece { position:absolute; width:12.5%; height:12.5%; pointer-events:none; z-index:2; transition-property:left,top,opacity,transform; transition-timing-function:linear; }
#catChess .cc-piece.moving { z-index:5; }
#catChess .cc-facing { width:118%; height:118%; margin:-14% 0 0 -9%; transition:transform .25s; }
#catChess .cc-facing.left { transform:scaleX(-1); }
#catChess .cc-piece.gone { opacity:0; transform:translateY(-40%) scale(.5) rotate(25deg); transition-duration:.5s !important; }
#catChess .cat { width:100%; height:100%; overflow:visible; }
#catChess .cat .bob { transform-box:view-box; transform-origin:50px 86px; animation:cc-breathe 3s ease-in-out infinite; animation-delay:var(--d,0s); }
#catChess .cat .tail { transform-box:view-box; transform-origin:26px 63px; animation:cc-tail 2.6s ease-in-out infinite; animation-delay:var(--d,0s); }
#catChess .cat .eye { transform-box:fill-box; transform-origin:center; animation:cc-blink 5s infinite; animation-delay:var(--d,0s); }
#catChess .cat .leg { transform-box:fill-box; transform-origin:50% 10%; }
#catChess .cat .head { transform-box:view-box; transform-origin:64px 54px; transition:transform .3s; }
#catChess .cat .ear { transform-box:fill-box; transform-origin:50% 100%; }
@keyframes cc-breathe { 0%,100% { transform:scale(1,1); } 50% { transform:scale(1.025,.975); } }
@keyframes cc-tail { 0%,100% { transform:rotate(-8deg); } 50% { transform:rotate(14deg); } }
@keyframes cc-blink { 0%,93%,100% { transform:scaleY(1); } 96% { transform:scaleY(.1); } }
/* Strutting: bouncy steps, chin up, tail high and swishing */
#catChess .walking .bob { animation:cc-strut .34s ease-in-out infinite; }
#catChess .walking .leg.a { animation:cc-step .34s ease-in-out infinite; }
#catChess .walking .leg.b { animation:cc-step .34s ease-in-out infinite reverse; }
#catChess .walking .tail { animation:cc-tail-strut .5s ease-in-out infinite; }
#catChess .walking .head { transform:rotate(-7deg); }
@keyframes cc-strut { 0%,100% { transform:translateY(0) rotate(-2deg); } 50% { transform:translateY(-5px) rotate(2deg); } }
@keyframes cc-step { 0%,100% { transform:rotate(-30deg); } 50% { transform:rotate(30deg); } }
@keyframes cc-tail-strut { 0%,100% { transform:rotate(12deg); } 50% { transform:rotate(26deg); } }
/* Knights pounce instead of walking */
#catChess .pouncing .bob { animation:cc-pounce var(--dur,.8s) ease-in-out 1; }
#catChess .pouncing .tail { animation:cc-tail-strut .3s ease-in-out infinite; }
@keyframes cc-pounce { 0% { transform:none; } 18% { transform:translateY(4px) scale(1.12,.82); } 55% { transform:translateY(-34px) rotate(-14deg) scale(.95,1.08); } 88% { transform:translateY(2px) scale(1.12,.88); } 100% { transform:none; } }
/* Picked up: ears perk, small hops, fast tail */
#catChess .selected .bob { animation:cc-perk .45s ease-in-out infinite alternate; }
#catChess .selected .tail { animation:cc-tail .6s ease-in-out infinite; }
#catChess .selected .ear { transform:scaleY(1.15); }
@keyframes cc-perk { from { transform:translateY(0); } to { transform:translateY(-5px); } }
/* A king in check puffs up and trembles */
#catChess .alarmed .bob { animation:cc-hiss .14s linear infinite; }
#catChess .alarmed .tail { animation:none; transform:rotate(30deg) scale(1.15); }
@keyframes cc-hiss { 0%,100% { transform:translateX(-1.5px) scale(1.08); } 50% { transform:translateX(1.5px) scale(1.1); } }
/* Idle fidgets */
#catChess .stretch .bob { animation:cc-stretch 1.4s ease-in-out 1; }
@keyframes cc-stretch { 0%,100% { transform:none; } 40%,60% { transform:scale(1.16,.86) translateX(-2px); } }
#catChess .lookback .head { transform:rotate(16deg); }
#catChess .twitch .ear { animation:cc-twitch .25s ease-in-out 3; }
@keyframes cc-twitch { 50% { transform:rotate(-18deg) scaleY(.85); } }
/* Winners celebrate */
#catChess .happy .bob { animation:cc-hop .5s ease-in-out infinite; }
#catChess .happy .tail { animation:cc-tail-strut .3s ease-in-out infinite; }
@keyframes cc-hop { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-9px) rotate(-4deg); } }
#catChess .cc-controls { display:flex; justify-content:center; flex-wrap:wrap; gap:8px; margin-top:12px; align-items:center; color:#aaa; }
#catChess .cc-btn { background:#333; color:#fff; border:2px solid #444; border-radius:12px; font-size:15px; font-weight:bold; padding:8px 12px; cursor:pointer; }
#catChess select { background:#333; color:#fff; border:2px solid #444; border-radius:10px; font-size:15px; padding:6px; }
#catChess .cc-note { color:#777; font-size:12px; margin-top:10px; }
`;

    // ---------- 4. GAME + SCREEN ----------
    const PLAYER = 'w', COMPUTER = 'b';
    let root, boardEl, squaresEl, statusEl, levelEl;
    let state, history, pieceEls, selected = null, legalFromSelected = [], lastMove = null;
    let busy = false, gameOver = false, fidgetTimer = null;

    function build() {
        const style = document.createElement('style');
        style.textContent = CSS;
        document.head.appendChild(style);

        root = document.createElement('div');
        root.id = 'catChess';
        root.innerHTML = `
<div class="cc-sheet" role="dialog" aria-label="Cat chess">
  <button class="cc-close" aria-label="Close">✕</button>
  <h2>😺 Cat Chess</h2>
  <div class="cc-status" aria-live="polite"></div>
  <div class="cc-board"><div class="cc-squares"></div></div>
  <div class="cc-controls">
    <button class="cc-btn" data-act="new">New game</button>
    <button class="cc-btn" data-act="undo">Undo</button>
    <label>Level <select><option value="easy">Kitten</option><option value="normal" selected>House cat</option><option value="hard">Lion</option></select></label>
  </div>
  <div class="cc-note">You are the cream cats. Pawns that reach the end become queens.</div>
</div>`;
        document.body.appendChild(root);

        boardEl = root.querySelector('.cc-board');
        squaresEl = root.querySelector('.cc-squares');
        statusEl = root.querySelector('.cc-status');
        levelEl = root.querySelector('select');
        for (let sq = 0; sq < 64; sq++) {
            const d = document.createElement('div');
            d.className = 'cc-sq ' + ((rowOf(sq) + colOf(sq)) % 2 ? 'dark' : 'light');
            squaresEl.appendChild(d);
        }

        root.querySelector('.cc-close').onclick = close;
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        root.querySelector('[data-act=new]').onclick = newGame;
        root.querySelector('[data-act=undo]').onclick = undo;
        boardEl.addEventListener('click', (e) => {
            const r = boardEl.getBoundingClientRect();
            const c = Math.floor(((e.clientX - r.left) / r.width) * 8);
            const row = Math.floor(((e.clientY - r.top) / r.height) * 8);
            if (onBoard(row, c)) onSquare(at(row, c));
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open')) close(); });
    }

    function placeEl(el, sq) {
        el.style.left = (colOf(sq) * 12.5) + '%';
        el.style.top = (rowOf(sq) * 12.5) + '%';
    }

    function setFacing(el, left) {
        el.querySelector('.cc-facing').classList.toggle('left', left);
    }

    function createPieceEl(piece, sq) {
        const el = document.createElement('div');
        el.className = 'cc-piece';
        el.setAttribute('aria-label', (piece[0] === 'w' ? 'cream ' : 'black ') + NAMES[piece[1]]);
        el.style.setProperty('--d', (-Math.random() * 3).toFixed(2) + 's');   // cats don't move in sync
        el.innerHTML = '<div class="cc-facing">' + catSVG(piece) + '</div>';
        setFacing(el, piece[0] === 'b');   // the two armies face each other
        placeEl(el, sq);
        boardEl.appendChild(el);
        return el;
    }

    function renderAll() {
        boardEl.querySelectorAll('.cc-piece').forEach((el) => el.remove());
        pieceEls = new Array(64).fill(null);
        state.board.forEach((p, sq) => { if (p) pieceEls[sq] = createPieceEl(p, sq); });
        renderSquares();
        updateStatus();
    }

    function renderSquares() {
        const targets = new Map(legalFromSelected.map((m) => [m.to, m]));
        squaresEl.childNodes.forEach((d, sq) => {
            d.classList.toggle('sel', sq === selected);
            d.classList.toggle('last', !!lastMove && (sq === lastMove.from || sq === lastMove.to));
            const m = targets.get(sq);
            d.classList.toggle('dot', !!m && !m.captured);
            d.classList.toggle('hit', !!m && !!m.captured);
        });
        pieceEls.forEach((el, sq) => { if (el) el.classList.toggle('selected', sq === selected); });
    }

    function updateStatus() {
        pieceEls.forEach((el) => el && el.classList.remove('alarmed', 'happy'));
        const moves = legalMoves(state);
        const checked = inCheck(state, state.turn);
        if (checked) {
            const k = pieceEls[kingSquare(state.board, state.turn)];
            if (k) k.classList.add('alarmed');
        }
        if (moves.length === 0) {
            gameOver = true;
            if (checked) {
                const winner = other(state.turn);
                statusEl.textContent = winner === PLAYER ? 'Checkmate! Your cats win 🎉' : 'Checkmate! The black cats win 🐾';
                state.board.forEach((p, sq) => { if (p && p[0] === winner) pieceEls[sq].classList.add('happy'); });
            } else {
                statusEl.textContent = 'Stalemate. The cats call it a draw and take a nap 😴';
            }
        } else if (onlyKingsLeft(state.board)) {
            gameOver = true;
            statusEl.textContent = 'Only the kings are left. Draw!';
        } else if (state.turn === PLAYER) {
            statusEl.textContent = checked ? 'Check! Protect your king 🙀' : 'Your move';
        } else {
            statusEl.textContent = 'The black cats are thinking… 🤔';
        }
    }

    function onSquare(sq) {
        if (busy || gameOver || state.turn !== PLAYER) return;
        const move = legalFromSelected.find((m) => m.to === sq);
        if (move) { play(move); return; }
        const p = state.board[sq];
        if (p && p[0] === PLAYER && sq !== selected) {
            selected = sq;
            legalFromSelected = legalMoves(state).filter((m) => m.from === sq);
        } else {
            selected = null;
            legalFromSelected = [];
        }
        renderSquares();
    }

    // Walk (or pounce) a cat from one square to another. Resolves on arrival.
    function strut(el, from, to, pounce) {
        const dc = colOf(to) - colOf(from), dr = rowOf(to) - rowOf(from);
        const dist = Math.max(Math.abs(dc), Math.abs(dr));
        const ms = pounce ? 750 : Math.min(1500, 280 + dist * 260);
        if (dc !== 0) setFacing(el, dc < 0);
        el.classList.remove('selected', 'stretch', 'lookback', 'twitch');
        el.classList.add('moving', pounce ? 'pouncing' : 'walking');
        el.style.setProperty('--dur', ms + 'ms');
        el.style.transitionDuration = ms + 'ms';
        void el.offsetWidth;   // start the transition from the current spot
        placeEl(el, to);
        return new Promise((resolve) => setTimeout(() => {
            el.classList.remove('moving', 'walking', 'pouncing');
            el.style.transitionDuration = '0ms';
            resolve();
        }, ms + 30));
    }

    function shoo(el) {
        if (!el) return;
        el.classList.add('gone');
        setTimeout(() => el.remove(), 550);
    }

    async function animateMove(m) {
        const el = pieceEls[m.from];
        const capSq = m.ep ? at(rowOf(m.from), colOf(m.to)) : m.to;
        const victim = m.captured ? pieceEls[capSq] : null;
        const steps = [strut(el, m.from, m.to, m.piece[1] === 'n')];
        if (victim) setTimeout(() => shoo(victim), 250);   // the captured cat runs off
        let rookFrom = -1, rookTo = -1;
        if (m.castle) {
            const row = rowOf(m.from);
            rookFrom = at(row, m.castle === 'K' ? 7 : 0);
            rookTo = at(row, m.castle === 'K' ? 5 : 3);
            steps.push(strut(pieceEls[rookFrom], rookFrom, rookTo, false));
        }
        await Promise.all(steps);

        pieceEls[capSq] = null;
        pieceEls[m.to] = el;
        pieceEls[m.from] = null;
        if (m.castle) { pieceEls[rookTo] = pieceEls[rookFrom]; pieceEls[rookFrom] = null; }
        if (m.promo) {
            // The pawn cat gets a tiara
            const left = el.querySelector('.cc-facing').classList.contains('left');
            el.querySelector('.cc-facing').innerHTML = catSVG(m.piece[0] + m.promo);
            setFacing(el, left);
            el.classList.add('happy');
            setTimeout(() => el.classList.remove('happy'), 1200);
        }
    }

    async function play(m) {
        busy = true;
        selected = null;
        legalFromSelected = [];
        renderSquares();
        history.push({ state, lastMove });
        await animateMove(m);
        state = makeMove(state, m);
        lastMove = m;
        renderSquares();
        updateStatus();
        busy = false;
        if (!gameOver && state.turn === COMPUTER) {
            busy = true;
            // Let the status text paint before the engine starts thinking
            setTimeout(() => {
                if (!root.classList.contains('open') || state.turn !== COMPUTER) { busy = false; return; }
                const reply = pickMove(state, levelEl.value);
                busy = false;
                if (reply) play(reply);
            }, 350);
        }
    }

    function newGame() {
        if (busy) return;
        state = initialState();
        history = [];
        selected = null; legalFromSelected = []; lastMove = null; gameOver = false;
        renderAll();
    }

    function undo() {
        if (busy || history.length === 0) return;
        let entry;
        do { entry = history.pop(); } while (entry.state.turn !== PLAYER && history.length);
        state = entry.state; lastMove = entry.lastMove;
        selected = null; legalFromSelected = []; gameOver = false;
        renderAll();
    }

    // Every few seconds a random idle cat stretches, looks back or twitches an ear
    function fidget() {
        if (busy || !pieceEls) return;
        const cats = pieceEls.filter((el) => el && !el.classList.contains('selected') && !el.classList.contains('alarmed'));
        if (!cats.length) return;
        const el = cats[Math.floor(Math.random() * cats.length)];
        const action = ['stretch', 'lookback', 'twitch'][Math.floor(Math.random() * 3)];
        el.classList.add(action);
        setTimeout(() => el.classList.remove(action), 1400);
    }

    function open() {
        if (!root) build();
        if (!state) newGame();
        root.classList.add('open');
        if (!fidgetTimer) fidgetTimer = setInterval(fidget, 1800);
    }

    function close() {
        root.classList.remove('open');
        clearInterval(fidgetTimer);
        fidgetTimer = null;
    }

    window.openCatChess = open;
    // Exposed for testing the rules without a browser
    window.CatChessRules = { initialState, legalMoves, makeMove, inCheck, pickMove, evaluate };
})();
