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
        // A pawn reaching the last row can become a queen, rook, bishop or knight
        const addPawn = (from, to, promote, extra) => {
            if (!promote) { add(from, to, extra); return; }
            for (const promo of ['q', 'r', 'b', 'n']) add(from, to, Object.assign({ promo }, extra));
        };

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
                    addPawn(sq, at(r1, c), r1 === lastRow);
                    if (r === startRow && !board[at(r + 2 * dir, c)]) add(sq, at(r + 2 * dir, c), { double: true });
                }
                for (const dc of [-1, 1]) {
                    if (!onBoard(r1, c + dc)) continue;
                    const target = at(r1, c + dc);
                    const victim = board[target];
                    if (victim && victim[0] !== turn) addPawn(sq, target, r1 === lastRow);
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

    // Read a position in FEN notation (only the first four fields are used)
    function fromFen(fen) {
        const [placement, turn, castle, ep] = fen.split(' ');
        const board = [];
        for (const ch of placement.replace(/\//g, '')) {
            if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(null);
            else board.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase());
        }
        const castling = { wK: castle.includes('K'), wQ: castle.includes('Q'), bK: castle.includes('k'), bQ: castle.includes('q') };
        const epSq = !ep || ep === '-' ? -1 : at(8 - Number(ep[1]), ep.charCodeAt(0) - 97);
        return { board, turn, castling, ep: epSq };
    }

    const squareName = (sq) => 'abcdefgh'[colOf(sq)] + (8 - rowOf(sq));

    // Standard algebraic notation for a legal move, e.g. Nbd7, exd5, e8=Q+, O-O
    function toSan(state, m) {
        let san;
        if (m.castle) {
            san = m.castle === 'K' ? 'O-O' : 'O-O-O';
        } else {
            const type = m.piece[1];
            const capture = m.captured ? 'x' : '';
            if (type === 'p') {
                san = (capture ? 'abcdefgh'[colOf(m.from)] + 'x' : '') + squareName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
            } else {
                const rivals = legalMoves(state).filter((x) => x.to === m.to && x.from !== m.from && x.piece === m.piece);
                let which = '';
                if (rivals.length) {
                    if (!rivals.some((x) => colOf(x.from) === colOf(m.from))) which = 'abcdefgh'[colOf(m.from)];
                    else if (!rivals.some((x) => rowOf(x.from) === rowOf(m.from))) which = String(8 - rowOf(m.from));
                    else which = squareName(m.from);
                }
                san = type.toUpperCase() + which + capture + squareName(m.to);
            }
        }
        const after = makeMove(state, m);
        if (inCheck(after, after.turn)) san += legalMoves(after).length ? '+' : '#';
        return san;
    }

    // ---------- 2. MATE SOLVER (for puzzles) ----------
    const givesCheck = (state, m) => inCheck(makeMove(state, m), other(state.turn));

    // A move for the side to move that forces mate within n of its own moves, or null
    function findMatingMove(state, n) {
        let moves = legalMoves(state);
        if (n === 1) moves = moves.filter((m) => givesCheck(state, m));   // a mating move is always a check
        else moves.sort((a, b) => givesCheck(state, b) - givesCheck(state, a));
        for (const m of moves) {
            if (defenderIsLost(makeMove(state, m), n - 1)) return m;
        }
        return null;
    }

    // Defender to move: does every reply still allow mate within `left` attacker moves?
    function defenderIsLost(state, left) {
        const replies = legalMoves(state);
        if (replies.length === 0) return inCheck(state, state.turn);   // mate yes, stalemate no
        if (left === 0) return false;
        return replies.every((r) => findMatingMove(makeMove(state, r), left) !== null);
    }

    // Fewest attacker moves needed to mate from here (attacker to move), up to max; Infinity if none
    function mateDistance(state, max) {
        for (let n = 1; n <= max; n++) if (findMatingMove(state, n)) return n;
        return Infinity;
    }

    // Puzzles: white (the cream cats) to move and mate. Each was found in
    // computer self-play games and checked with the solver above to have a
    // forced mate in exactly N moves and only one winning first move.
    const PUZZLES = {
        1: [
            '6k1/R4ppp/8/8/8/2P5/P1b1KPPP/7R w - -',
            '5k1r/ppr2ppp/4b3/1B6/8/8/PPP3PP/R2Q1RK1 w - -',
            'r4bkr/ppp3pp/8/3np3/8/1QPP1P2/PP5P/R1B2K1R w - -',
            '6k1/p1R2ppp/8/8/3nB3/8/br4PP/6KR w - -',
            'r1k2b2/1pp2p2/p7/8/3R4/7P/PPP2P2/4R1K1 w - -',
            '5k1r/p4pp1/7p/2pQ4/5B2/8/PPP1KPPP/R6R w - -',
            '5k2/5p2/5P2/8/7R/7P/1P3P2/6K1 w - -',
            '8/8/7R/1p1Q4/2B1N1k1/8/1PP2PPP/5RK1 w - -',
            'k6r/6pp/2p2p2/3B4/8/4B3/1RP2PPP/4K2R w K -',
            'r4b1r/pp2kppp/6n1/1B2B3/4P1Q1/8/PPP2PPP/R3K2R w KQ -'
        ],
        2: [
            'r4bkr/ppp3pp/5n2/4p3/8/2PP1P2/PP5P/R1BQ1K1R w - -',
            'r1b1kb1r/ppQ2ppp/3p4/4p3/8/4P3/PP1P1PPP/R1B1KB1R w KQkq -',
            '6k1/2Q5/8/8/1p1P4/8/2P2KPP/2R5 w - -',
            '6k1/6p1/p7/2p5/8/P6Q/8/1KR5 w - -',
            '6k1/Rp3ppp/8/8/8/4P3/1P4PK/2r2R2 w - -',
            'r2k3r/pp2bppp/3p4/2pN1Q2/8/8/PPP1BPPP/R1B1K2R w KQ -',
            '5k1r/pQ3ppp/8/2pp4/5B2/8/PPP1KPPP/R6R w - -',
            '6k1/5p2/5P2/8/2R4p/7P/1P3P2/6K1 w - -',
            '4k3/2Q2p2/8/7p/p4B2/P7/P1P2PPP/R3K2R w KQ -',
            '2Q5/6k1/5p1p/8/2R3P1/7P/8/6K1 w - -'
        ],
        3: [
            'k7/p5p1/3P4/8/7p/2P5/P7/1R4K1 w - -',
            '8/2p2p2/2P2P1k/1p6/8/8/1P6/1K4Q1 w - -',
            '7k/8/8/p6P/P1P1B1P1/2R5/1P6/6K1 w - -',
            '6k1/5p2/8/8/4B2p/P6P/P3RP2/5K1R w - -',
            '2rk1b1r/pQp1p1pp/5p2/4P3/8/8/RPP2PPP/2B1KB1R w K -',
            '8/2R5/7k/3BP3/8/7P/P1P2P1P/6K1 w - -',
            '6R1/R7/5k2/8/8/3B2p1/P4PP1/1K6 w - -',
            '5R2/p5Rp/8/k2p4/3P4/8/5P1K/8 w - -',
            '1k6/1p6/1B6/5p1p/8/8/7P/6KR w - -'
        ]
    };

    // ---------- 3. THE COMPUTER PLAYER ----------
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
        const key = (m) => (m.captured ? VALUE[m.captured[1]] * 10 - VALUE[m.piece[1]] + 1000 : 0) + (m.promo ? VALUE[m.promo] : 0);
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

    // ---------- 3b. GAME REVIEW ----------
    // Each move is compared with the best move the engine finds. The score
    // difference (in centipawns, 100 = one pawn) gives the move's label, and
    // a win-chance curve turns it into an accuracy percentage.
    const REVIEW_DEPTH = 2;
    const LABELS = {
        best: { icon: '✨', text: 'Best move', one: 'best move', many: 'best moves' },
        good: { icon: '👍', text: 'Good', one: 'good move', many: 'good moves' },
        inaccuracy: { icon: '🤔', text: 'Inaccuracy', one: 'inaccuracy', many: 'inaccuracies' },
        mistake: { icon: '❌', text: 'Mistake', one: 'mistake', many: 'mistakes' },
        blunder: { icon: '💥', text: 'Blunder', one: 'blunder', many: 'blunders' }
    };
    const clampCp = (cp) => Math.max(-1500, Math.min(1500, cp));
    const winChance = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clampCp(cp))) - 1);
    const isMateScore = (cp) => Math.abs(cp) > MATE - 1000;

    function reviewMove(before, played) {
        let best = null, bestScore = -Infinity, playedScore = null;
        for (const m of orderMoves(legalMoves(before))) {
            const score = -negamax(makeMove(before, m), REVIEW_DEPTH - 1, -Infinity, Infinity, 1, true);
            if (score > bestScore) { bestScore = score; best = m; }
            if (m.from === played.from && m.to === played.to && m.promo === played.promo) playedScore = score;
        }
        const loss = clampCp(bestScore) - clampCp(playedScore);
        const sameAsBest = best.from === played.from && best.to === played.to && best.promo === played.promo;
        let label;
        if (sameAsBest || loss <= 15) label = 'best';
        else if (loss <= 50) label = 'good';
        else if (loss <= 120) label = 'inaccuracy';
        else if (loss <= 300) label = 'mistake';
        else label = 'blunder';
        // Walking into a forced mate, or letting a forced mate slip, always counts
        let note = '';
        if (isMateScore(playedScore) && playedScore < 0 && !(isMateScore(bestScore) && bestScore < 0)) { label = 'blunder'; note = 'This lets the other side force mate.'; }
        else if (isMateScore(bestScore) && bestScore > 0 && !(isMateScore(playedScore) && playedScore > 0)) {
            if (label === 'best' || label === 'good' || label === 'inaccuracy') label = 'mistake';
            note = 'There was a forced mate here.';
        }
        const accuracy = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, winChance(bestScore) - winChance(playedScore))) - 3.1669));
        return { label, loss: Math.max(0, loss), best: sameAsBest ? null : best, bestSan: sameAsBest ? null : toSan(before, best), accuracy, note };
    }

    // ---------- 4. THE CATS ----------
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
#catChess .cc-modes { display:flex; gap:6px; background:#121212; border:2px solid #333; border-radius:14px; padding:5px; margin:8px 0 4px; }
#catChess .cc-mode { flex:1; background:transparent; color:#aaa; border:none; border-radius:10px; font-size:15px; font-weight:bold; padding:8px; cursor:pointer; }
#catChess .cc-mode.active { background:#3700b3; color:#fff; }
#catChess [hidden] { display:none !important; }
#catChess .cc-promo { position:absolute; inset:0; z-index:10; background:rgba(18,18,18,0.75); display:flex; align-items:center; justify-content:center; cursor:default; }
#catChess .cc-promo-box { background:#1e1e1e; border:2px solid #bb86fc; border-radius:16px; padding:12px; }
#catChess .cc-promo-box div { color:#ddd; font-weight:bold; margin-bottom:8px; }
#catChess .cc-promo-box button { background:#333; border:2px solid #444; border-radius:12px; width:64px; height:78px; margin:3px; cursor:pointer; color:#ddd; font-size:11px; padding:2px; }
#catChess .cc-promo-box button svg { width:56px; height:56px; }
#catChess .cc-sq.best::before { content:''; position:absolute; inset:0; box-shadow:inset 0 0 0 4px #2ecc71; z-index:1; }
#catChess .cc-summary { margin-top:12px; color:#ddd; font-size:14px; line-height:1.6; }
#catChess .cc-summary b { color:#fff; font-size:18px; }
#catChess .cc-movelist { margin-top:8px; max-height:170px; overflow-y:auto; background:#121212; border:2px solid #333; border-radius:12px; padding:6px; display:grid; grid-template-columns:34px 1fr 1fr; gap:2px 6px; text-align:left; font-size:14px; }
#catChess .cc-movelist .num { color:#777; text-align:right; padding:4px 0; }
#catChess .cc-movelist .mv { padding:4px 6px; border-radius:8px; cursor:pointer; color:#ddd; }
#catChess .cc-movelist .mv.cur { background:#3700b3; color:#fff; }
#catChess .cc-movelist .mv.blunder { color:#ff6b6b; } #catChess .cc-movelist .mv.mistake { color:#f39c12; } #catChess .cc-movelist .mv.inaccuracy { color:#f7d774; }
#catChess .cc-movelist .mv.cur { color:#fff; }
`;

    // ---------- 5. GAME + SCREEN ----------
    const PLAYER = 'w', COMPUTER = 'b';
    let root, boardEl, squaresEl, statusEl, levelEl;
    let state, history, pieceEls, selected = null, legalFromSelected = [], lastMove = null;
    let busy = false, gameOver = false, fidgetTimer = null;
    let mode = 'game', savedGame = null, puzzle = null, mateEl;
    let resigned = false, reviewing = false, review = null, reviewPly = -1;
    const puzzleIndex = { 1: -1, 2: -1, 3: -1 };   // which puzzle of each kind was shown last
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  <div class="cc-modes" role="tablist">
    <button class="cc-mode active" data-mode="game">Play the computer</button>
    <button class="cc-mode" data-mode="puzzle">🧩 Puzzles</button>
  </div>
  <div class="cc-status" aria-live="polite"></div>
  <div class="cc-board"><div class="cc-squares"></div></div>
  <div class="cc-controls" data-for="game">
    <button class="cc-btn" data-act="new">New game</button>
    <button class="cc-btn" data-act="undo">Undo</button>
    <button class="cc-btn" data-act="resign">Resign</button>
    <button class="cc-btn" data-act="review" hidden>📋 Review game</button>
    <label>Level <select class="cc-level"><option value="easy">Kitten</option><option value="normal" selected>House cat</option><option value="hard">Lion</option></select></label>
  </div>
  <div class="cc-controls" data-for="puzzle" hidden>
    <select class="cc-mate" aria-label="Puzzle type"><option value="1">Mate in 1</option><option value="2" selected>Mate in 2</option><option value="3">Mate in 3</option></select>
    <button class="cc-btn" data-act="hint">Hint</button>
    <button class="cc-btn" data-act="retry">Retry</button>
    <button class="cc-btn" data-act="next">Next puzzle</button>
  </div>
  <div class="cc-review" hidden>
    <div class="cc-summary"></div>
    <div class="cc-movelist"></div>
    <div class="cc-controls">
      <button class="cc-btn" data-act="first" aria-label="Start">⏮</button>
      <button class="cc-btn" data-act="prev" aria-label="Previous move">◀</button>
      <button class="cc-btn" data-act="fwd" aria-label="Next move">▶</button>
      <button class="cc-btn" data-act="end" aria-label="Last move">⏭</button>
      <button class="cc-btn" data-act="done">Done</button>
    </div>
  </div>
  <div class="cc-note" data-for="game">You are the cream cats. A pawn that reaches the end can become any cat you choose.</div>
  <div class="cc-note" data-for="puzzle" hidden>Cream to move and checkmate. The black cats always defend as well as they can.</div>
</div>`;
        document.body.appendChild(root);

        boardEl = root.querySelector('.cc-board');
        squaresEl = root.querySelector('.cc-squares');
        statusEl = root.querySelector('.cc-status');
        levelEl = root.querySelector('.cc-level');
        mateEl = root.querySelector('.cc-mate');
        for (let sq = 0; sq < 64; sq++) {
            const d = document.createElement('div');
            d.className = 'cc-sq ' + ((rowOf(sq) + colOf(sq)) % 2 ? 'dark' : 'light');
            squaresEl.appendChild(d);
        }

        root.querySelector('.cc-close').onclick = close;
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        root.querySelector('[data-act=new]').onclick = newGame;
        root.querySelector('[data-act=undo]').onclick = undo;
        root.querySelectorAll('.cc-mode').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
        root.querySelector('[data-act=resign]').onclick = resign;
        root.querySelector('[data-act=review]').onclick = startReview;
        root.querySelector('[data-act=first]').onclick = () => showPly(-1);
        root.querySelector('[data-act=prev]').onclick = () => showPly(reviewPly - 1);
        root.querySelector('[data-act=fwd]').onclick = () => showPly(reviewPly + 1, true);
        root.querySelector('[data-act=end]').onclick = () => showPly(review.length - 1);
        root.querySelector('[data-act=done]').onclick = endReview;
        root.querySelector('[data-act=hint]').onclick = hint;
        root.querySelector('[data-act=retry]').onclick = () => { if (!busy) loadPuzzle(puzzle.n, puzzle.index); };
        root.querySelector('[data-act=next]').onclick = () => nextPuzzle(Number(mateEl.value));
        mateEl.onchange = () => nextPuzzle(Number(mateEl.value));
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

    function renderSquares(bestMove) {
        const targets = new Map(legalFromSelected.map((m) => [m.to, m]));
        squaresEl.childNodes.forEach((d, sq) => {
            d.classList.toggle('best', !!bestMove && (sq === bestMove.from || sq === bestMove.to));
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
        if (resigned && mode === 'game') {
            gameOver = true;
            statusEl.textContent = 'You resigned. The black cats purr smugly 😼';
            state.board.forEach((p, sq) => { if (p && p[0] === COMPUTER) pieceEls[sq].classList.add('happy'); });
        } else if (moves.length === 0) {
            gameOver = true;
            if (checked) {
                const winner = other(state.turn);
                if (mode === 'puzzle') statusEl.textContent = 'Solved! 🎉 Checkmate in ' + puzzle.n + '. Try the next puzzle.';
                else statusEl.textContent = winner === PLAYER ? 'Checkmate! Your cats win 🎉' : 'Checkmate! The black cats win 🐾';
                state.board.forEach((p, sq) => { if (p && p[0] === winner) pieceEls[sq].classList.add('happy'); });
            } else {
                statusEl.textContent = 'Stalemate. The cats call it a draw and take a nap 😴';
            }
        } else if (onlyKingsLeft(state.board)) {
            gameOver = true;
            statusEl.textContent = 'Only the kings are left. Draw!';
        } else if (mode === 'puzzle') {
            statusEl.textContent = state.turn === PLAYER
                ? 'Mate in ' + puzzle.n + ': ' + puzzle.left + (puzzle.left === 1 ? ' move' : ' moves') + ' left'
                : 'The black cats look for a way out… 🐾';
        } else if (state.turn === PLAYER) {
            statusEl.textContent = checked ? 'Check! Protect your king 🙀' : 'Your move';
        } else {
            statusEl.textContent = 'The black cats are thinking… 🤔';
        }
        const reviewBtn = root.querySelector('[data-act=review]');
        reviewBtn.hidden = !(mode === 'game' && gameOver && history.length > 0);
        root.querySelector('[data-act=resign]').hidden = mode !== 'game' || gameOver;
    }

    function onSquare(sq) {
        if (busy || gameOver || reviewing || state.turn !== PLAYER) return;
        const options = legalFromSelected.filter((m) => m.to === sq);
        if (options.length > 1) { choosePromotion(options); return; }
        if (options.length === 1) { play(options[0]); return; }
        const p = state.board[sq];
        if (p && p[0] === PLAYER) {   // tapping a selected cat again keeps it selected
            selected = sq;
            legalFromSelected = legalMoves(state).filter((m) => m.from === sq);
        } else {
            selected = null;
            legalFromSelected = [];
        }
        renderSquares();
    }

    // A pawn reached the last row: let the player pick its new cat
    function choosePromotion(options) {
        const picker = document.createElement('div');
        picker.className = 'cc-promo';
        picker.innerHTML = '<div class="cc-promo-box"><div>Choose a new cat</div></div>';
        const box = picker.firstChild;
        for (const m of options) {
            const btn = document.createElement('button');
            btn.innerHTML = catSVG(PLAYER + m.promo) + NAMES[m.promo];
            btn.setAttribute('aria-label', 'Promote to ' + NAMES[m.promo]);
            btn.onclick = (e) => { e.stopPropagation(); picker.remove(); play(m); };
            box.appendChild(btn);
        }
        picker.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === picker) picker.remove(); });
        boardEl.appendChild(picker);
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
        review = null;
        await animateMove(m);
        state = makeMove(state, m);
        lastMove = m;
        renderSquares();
        if (mode === 'puzzle') { await puzzleAfterMove(); return; }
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

    // ---------- 6. PUZZLES ----------
    async function puzzleAfterMove() {
        if (state.turn === PLAYER) {   // the black cats just defended
            updateStatus();
            busy = false;
            return;
        }
        const replies = legalMoves(state);
        if (replies.length === 0 && inCheck(state, COMPUTER)) {   // checkmate: solved
            updateStatus();
            busy = false;
            return;
        }
        puzzle.left--;
        if (!defenderIsLost(state, puzzle.left)) {
            statusEl.textContent = 'Not quite: the black cats can escape after that. Try again!';
            await sleep(1500);
            const entry = history.pop();
            state = entry.state; lastMove = entry.lastMove;
            puzzle.left++;
            gameOver = false;
            renderAll();
            busy = false;
            return;
        }
        updateStatus();
        await sleep(450);
        // Defend as stubbornly as possible: pick the reply that delays mate the longest
        let best = [], bestDist = -1;
        for (const r of replies) {
            const d = mateDistance(makeMove(state, r), puzzle.left);
            if (d > bestDist) { bestDist = d; best = [r]; } else if (d === bestDist) best.push(r);
        }
        play(best[Math.floor(Math.random() * best.length)]);
    }

    function loadPuzzle(n, index) {
        puzzleIndex[n] = index;
        puzzle = { n, index, left: n };
        state = fromFen(PUZZLES[n][index]);
        history = [];
        selected = null; legalFromSelected = []; lastMove = null; gameOver = false;
        renderAll();
    }

    function nextPuzzle(n) {
        if (busy) return;
        const list = PUZZLES[n];
        const index = puzzleIndex[n] < 0 ? Math.floor(Math.random() * list.length) : (puzzleIndex[n] + 1) % list.length;
        loadPuzzle(n, index);
    }

    function hint() {
        if (busy || gameOver || mode !== 'puzzle' || state.turn !== PLAYER) return;
        const m = findMatingMove(state, puzzle.left);
        if (!m) return;
        selected = m.from;
        legalFromSelected = legalMoves(state).filter((x) => x.from === m.from);
        renderSquares();
        statusEl.textContent = 'Hint: this cat makes the winning move 🐾';
    }

    function setMode(newMode) {
        if (busy || reviewing || newMode === mode) return;
        if (mode === 'game') savedGame = { state, history, lastMove, resigned };
        mode = newMode;
        root.querySelectorAll('.cc-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
        root.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== mode; });
        if (mode === 'puzzle') {
            nextPuzzle(Number(mateEl.value));
        } else if (savedGame) {
            state = savedGame.state; history = savedGame.history; lastMove = savedGame.lastMove; resigned = savedGame.resigned;
            selected = null; legalFromSelected = []; gameOver = false;
            renderAll();
        } else {
            newGame();
        }
    }

    function newGame() {
        if (busy || reviewing) return;
        state = initialState();
        history = [];
        resigned = false; review = null;
        selected = null; legalFromSelected = []; lastMove = null; gameOver = false;
        renderAll();
    }

    function undo() {
        if (busy || reviewing || history.length === 0) return;
        resigned = false; review = null;
        let entry;
        do { entry = history.pop(); } while (entry.state.turn !== PLAYER && history.length);
        state = entry.state; lastMove = entry.lastMove;
        selected = null; legalFromSelected = []; gameOver = false;
        renderAll();
    }

    function resign() {
        if (busy || gameOver || reviewing || mode !== 'game' || history.length === 0) return;
        resigned = true;
        selected = null; legalFromSelected = [];
        renderSquares();
        updateStatus();
    }

    // ---------- 7. REVIEW SCREEN ----------
    const plyMove = (i) => (i + 1 < history.length ? history[i + 1].lastMove : lastMove);

    async function startReview() {
        if (busy || !gameOver || history.length === 0) return;
        busy = true;
        if (!review) {
            const result = [];
            for (let i = 0; i < history.length; i++) {
                statusEl.textContent = 'The cats are studying the game… ' + Math.round((i / history.length) * 100) + '%';
                await sleep(0);   // keep the screen responsive between moves
                const before = history[i].state, move = plyMove(i);
                result.push(Object.assign({ color: before.turn, san: toSan(before, move), move }, reviewMove(before, move)));
            }
            review = result;
        }
        busy = false;
        reviewing = true;
        root.querySelectorAll('[data-for], .cc-modes').forEach((el) => { el.hidden = true; });
        root.querySelector('.cc-review').hidden = false;
        renderReviewSummary();
        showPly(review.length - 1);
    }

    function endReview() {
        if (busy) return;
        reviewing = false;
        root.querySelector('.cc-review').hidden = true;
        root.querySelector('.cc-modes').hidden = false;
        root.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== mode; });
        state = makeMove(history[history.length - 1].state, plyMove(history.length - 1));
        lastMove = plyMove(history.length - 1);
        renderAll();
    }

    function renderReviewSummary() {
        const side = (color) => review.filter((r) => r.color === color);
        const acc = (list) => (list.length ? Math.round(list.reduce((a, r) => a + r.accuracy, 0) / list.length) : 0);
        const mine = side(PLAYER);
        const count = (label) => mine.filter((r) => r.label === label).length;
        const parts = Object.keys(LABELS).map((k) => LABELS[k].icon + ' ' + count(k) + ' ' + (count(k) === 1 ? LABELS[k].one : LABELS[k].many));
        root.querySelector('.cc-summary').innerHTML =
            'Your accuracy: <b>' + acc(mine) + '%</b> · Black cats: ' + acc(side(COMPUTER)) + '%<br>' + parts.join(' · ');

        const list = root.querySelector('.cc-movelist');
        list.innerHTML = '';
        review.forEach((r, i) => {
            if (r.color === 'w' || i === 0) {
                const num = document.createElement('div');
                num.className = 'num';
                num.textContent = Math.floor(i / 2) + 1 + '.';
                list.appendChild(num);
                if (r.color === 'b') list.appendChild(document.createElement('div'));
            }
            const cell = document.createElement('div');
            cell.className = 'mv ' + r.label;
            cell.dataset.ply = i;
            cell.textContent = r.san + (r.label === 'best' || r.label === 'good' ? '' : ' ' + LABELS[r.label].icon);
            cell.onclick = () => showPly(i, i === reviewPly + 1);
            list.appendChild(cell);
        });
    }

    // Show the board right after ply i (-1 = start position); optionally walk the cat there
    async function showPly(i, animate) {
        if (busy || !review) return;
        i = Math.max(-1, Math.min(review.length - 1, i));
        selected = null; legalFromSelected = [];
        pieceEls && pieceEls.forEach((el) => el && el.classList.remove('alarmed', 'happy'));
        if (i >= 0 && animate && i === reviewPly + 1) {
            busy = true;
            state = history[i].state; lastMove = i > 0 ? review[i - 1].move : null;
            drawStatic();
            await animateMove(review[i].move);
            busy = false;
        }
        reviewPly = i;
        if (i < 0) {
            state = history[0].state; lastMove = null;
            drawStatic();
            statusEl.textContent = 'Start position. Press ▶ to step through the game.';
        } else {
            const r = review[i];
            state = makeMove(history[i].state, r.move); lastMove = r.move;
            const weak = r.label !== 'best' && r.label !== 'good';   // only point out a better move for real errors
            drawStatic(weak ? r.best : null);
            const who = r.color === PLAYER ? 'You' : 'Black cats';
            let text = (Math.floor(i / 2) + 1) + (r.color === 'w' ? '. ' : '… ') + r.san + ' (' + who + '): ' + LABELS[r.label].icon + ' ' + LABELS[r.label].text;
            if (weak && r.bestSan) text += '. Better was ' + r.bestSan + ' (green), about ' + (r.loss / 100).toFixed(1) + ' pawns better';
            text += '.' + (r.note ? ' ' + r.note : '');
            statusEl.textContent = text;
        }
        root.querySelectorAll('.cc-movelist .mv').forEach((el) => el.classList.toggle('cur', Number(el.dataset.ply) === i));
        const cur = root.querySelector('.cc-movelist .mv.cur');
        if (cur) cur.scrollIntoView({ block: 'nearest' });
    }

    // Draw the current position without touching the game status
    function drawStatic(bestMove) {
        boardEl.querySelectorAll('.cc-piece').forEach((el) => el.remove());
        pieceEls = new Array(64).fill(null);
        state.board.forEach((p, sq) => { if (p) pieceEls[sq] = createPieceEl(p, sq); });
        renderSquares(bestMove);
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
    window.CatChessRules = { initialState, legalMoves, makeMove, inCheck, pickMove, evaluate, fromFen, toSan, reviewMove, findMatingMove, defenderIsLost, mateDistance, current: () => state,
        // Testing helper: set up a position in the game tab
        debugLoad: (fen) => { state = fromFen(fen); history = []; lastMove = null; gameOver = false; resigned = false; review = null; renderAll(); } };
})();
