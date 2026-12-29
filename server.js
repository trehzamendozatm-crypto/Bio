'use strict';
/* Biozone v3 : site public + API + bot Telegram (Node 18+, aucune dépendance) */
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = process.env, N = (k, d) => E[k] === undefined ? d : +E[k];
const TOKEN = E.BOT_TOKEN || '', TG = E.TG_API || 'https://api.telegram.org';
const PORT = +E.PORT || 3000, BASE = (E.BASE_URL || E.RENDER_EXTERNAL_URL || 'http://localhost:' + PORT).replace(/\/$/, ''), SECURE = BASE.startsWith('https');
const BOT = E.BOT_USERNAME || 'biozonetm_bot', ADMINS = (E.ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
const DIR = E.DATA_DIR || path.join(__dirname, 'data'), FILE = path.join(DIR, 'db.json');
const STORE = E.STORAGE_CHAT_ID || ''; // canal privé : sauvegarde de la base + stockage des médias envoyés depuis le site
const COINS0 = N('COINS_BONUS', 10), PPE = N('PIECES_PAR_ETOILE', 10), PACKS = [5, 10, 20];
const PR = { music: N('MUSIC_PRIX', 5), fondImg: N('FOND_IMG_PRIX', 3), fondVid: N('FOND_VID_PRIX', 5), fx: N('FX_PRIX', 5), cert: N('CERT_PRIX', 200) };
const REF = N('REF_BONUS', 5), REFNEW = N('REF_NEW_BONUS', 2), RMIN = N('RESEAUX_MIN', 4), RMAX = 5, PMAX = 12;
const MAIL_KEY = E.RESEND_API_KEY || '', MAIL_FROM = E.MAIL_FROM || 'Biozone <onboarding@resend.dev>';
const FX = { fete: '5046509860389126442', coeur: '5159385139981059251' };
const FONTS = ['Inter', 'Poppins', 'Montserrat', 'Playfair Display', 'Bebas Neue', 'Righteous', 'Orbitron', 'Roboto Mono'];
const NETS = { tiktok: ['TikTok', 'https://tiktok.com/@', 'tiktok.com'], youtube: ['YouTube', 'https://youtube.com/@', 'youtube.com'], instagram: ['Instagram', 'https://instagram.com/', 'instagram.com'], x: ['X', 'https://x.com/', 'x.com'], facebook: ['Facebook', 'https://facebook.com/', 'facebook.com'], spotify: ['Spotify', '', 'spotify.com'], telegram: ['Telegram', 'https://t.me/', 't.me'], whatsapp: ['WhatsApp', 'https://wa.me/', 'wa.me'], linkedin: ['LinkedIn', 'https://linkedin.com/in/', 'linkedin.com'], github: ['GitHub', 'https://github.com/', 'github.com'], twitch: ['Twitch', 'https://twitch.tv/', 'twitch.tv'], autre: ['Site web', '', ''] };
process.on('unhandledRejection', e => console.error('unhandledRejection', e));
process.on('uncaughtException', e => console.error('uncaughtException', e));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const httpsUrl = s => { try { const u = new URL(s); return u.protocol === 'https:' ? u.href : ''; } catch (_) { return ''; } };
function toUrl(net, v) {
  const n = NETS[net]; v = String(v || '').trim().slice(0, 300); if (!n) return '';
  if (/^https?:\/\//i.test(v)) {
    const u = httpsUrl(v.replace(/^http:/i, 'https:')); if (!u) return '';
    if (n[2]) { const h = new URL(u).hostname.replace(/^www\./, ''); const ok = h === n[2] || h.endsWith('.' + n[2]) || (net === 'whatsapp' && /whatsapp\.com$/.test(h)) || (net === 'youtube' && h === 'youtu.be') || (net === 'x' && h === 'twitter.com'); if (!ok) return ''; }
    return u;
  }
  if (!n[1]) return ''; const h = v.replace(/^@/, '');
  if (net === 'whatsapp') return /^\+?\d{6,15}$/.test(h) ? n[1] + h.replace('+', '') : '';
  return /^[\w.\-]{2,60}$/.test(h) ? n[1] + h : '';
}

/* ---------- base de données : fichier local + sauvegarde automatique dans Telegram ---------- */
try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { console.error('Dossier de données impossible :', e.message); }
let db = { users: {}, posts: [], fonds: [], seq: 0, fseq: 0, pseq: 0, banned: [], models: {}, feats: {}, ads: [], aseq: 0, codes: {}, uploads: {}, sessions: {}, secret: '', channels: null };
const load = txt => { try { db = Object.assign(db, JSON.parse(txt)); return true; } catch (_) { return false; } };
try { if (fs.existsSync(FILE)) load(fs.readFileSync(FILE, 'utf8')); } catch (_) {}
function migrate() {
  db.secret = db.secret || crypto.randomBytes(24).toString('hex');
  if (!db.channels) db.channels = [{ nom: 'Canal Biozone', id: '@biozonetm', url: 'https://t.me/biozonetm' }, { nom: 'Groupe Biozone', id: '', url: 'https://t.me/+ycQ7yE40s90xMzhk' }];
  for (const u of Object.values(db.users)) {
    if (u.coins == null) u.coins = COINS0; u.owned = Object.assign({ fx: false, cert: false, fonds: [] }, u.owned); u.ent = Object.assign({ certif: false, faq: false }, u.ent);
    u.portfolio = u.portfolio || []; u.ref = u.ref || ''; u.music = u.music || null; u.fondPerso = u.fondPerso || null;
    u.theme = Object.assign({ fond: '1', couleur: '', motif: '', orbite: [], anim: true, font: 'Inter' }, u.theme); u.theme.fond = String(u.theme.fond);
    u.theme.cadre = Object.assign({ forme: 'cercle', style: 'solide', couleur: '#ffffff', ep: 4, taille: 100, zoom: 1, x: 50, y: 50 }, u.theme.cadre);
    if ((u.sub || 0) > Date.now()) { u.owned.fx = true; u.ent.certif = true; u.ent.faq = true; } // anciens abonnés : fonctions gardées
    u.owned.f = u.owned.f || []; u.owned.models = u.owned.models || []; u.mlinks = u.mlinks || []; u.mligne = u.mligne || ''; u.theme.modele = +u.theme.modele || 0;
    if (!u.legacyF) { // conserve ce que les anciens utilisateurs avaient déjà
      u.legacyF = true; const g = (...ids) => ids.forEach(i => { if (!u.owned.f.includes(i)) u.owned.f.push(i); });
      if (u.owned.fx) g('motif', 'orbite'); if (u.owned.cert || u.ent.certif) g('cert', 'badge_style', 'badge_img'); if (u.ent.faq) g('faq'); if (u.music) g('musique');
      if (u.fondPerso) { g('fond_perso'); if (u.fondPerso.type === 'video') g('fond_video'); } if (u.portfolio.length) g('portfolio');
      if (db.posts.some(p => p.uid === u.id && p.dest === 'live')) g('live'); if (db.posts.some(p => p.uid === u.id && p.lien)) g('vente');
    }
  }
}
migrate();
let timer = null, bkTimer = null, bkBusy = false, dirty = false, lastMid = 0;
const save = () => { clearTimeout(timer); timer = setTimeout(() => fs.writeFile(FILE, JSON.stringify(db), e => e && console.error('save', e.message)), 400); backupSoon(); };
async function upload(method, fields, field, buf, name, mime) {
  const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  fd.append(field, new Blob([buf], { type: mime || 'application/octet-stream' }), name);
  try { return await (await fetch(`${TG}/bot${TOKEN}/${method}`, { method: 'POST', body: fd })).json(); } catch (e) { return { ok: false, description: String(e) }; }
}
function backupSoon() { dirty = true; if (!STORE || !TOKEN || bkTimer) return; bkTimer = setTimeout(() => { bkTimer = null; backup(); }, N('BACKUP_DELAY', 20000)); }
async function backup() {
  if (!STORE || !TOKEN || bkBusy || !dirty) return; bkBusy = true; dirty = false;
  try {
    const r = await upload('sendDocument', { chat_id: STORE, disable_notification: true, caption: 'Sauvegarde Biozone ' + new Date().toISOString() }, 'document', Buffer.from(JSON.stringify(db)), 'biozone-db.json', 'application/json');
    if (!r.ok) throw new Error(r.description);
    const mid = r.result.message_id; await tg('pinChatMessage', { chat_id: STORE, message_id: mid, disable_notification: true });
    await tg('deleteMessage', { chat_id: STORE, message_id: mid + 1 }); if (lastMid) await tg('deleteMessage', { chat_id: STORE, message_id: lastMid }); lastMid = mid;
  } catch (e) { dirty = true; console.error('⚠ Sauvegarde Telegram impossible :', e.message); warnAdmins('bk', `⚠️ <b>Sauvegarde impossible</b> : ${esc(e.message)}\nVérifiez que le bot est administrateur du canal de stockage avec : ${RIGHTS}. Envoyez /diagnostic pour voir l'état.`); }
  bkBusy = false;
}
async function restore() {
  if (!STORE || !TOKEN) return;
  if (fs.existsSync(FILE) && fs.statSync(FILE).size > 50) return console.log('Base locale trouvée.');
  const r = await tg('getChat', { chat_id: STORE }); if (!r.ok) return warnAdmins('restore', `⚠️ Canal de stockage inaccessible : ${esc(r.description)}`), console.error('⚠ Canal de stockage inaccessible (le bot doit en être administrateur) :', r.description);
  const m = r.result.pinned_message; if (!m || !m.document) return console.log('Aucune sauvegarde dans le canal de stockage (première utilisation).');
  lastMid = m.message_id; const f = await tg('getFile', { file_id: m.document.file_id }); if (!f.ok) return;
  try { const t = await (await fetch(`${TG}/file/bot${TOKEN}/${f.result.file_path}`)).text(); if (load(t)) { migrate(); fs.writeFile(FILE, t, () => {}); console.log('✔ Base restaurée depuis Telegram :', Object.keys(db.users).length, 'comptes'); } } catch (e) { console.error('restauration', e.message); }
}
const flush = async () => { try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (_) {} dirty = true; clearTimeout(bkTimer); bkTimer = null; await Promise.race([backup(), sleep(8000)]); };
process.on('SIGTERM', async () => { await flush(); process.exit(0); });

/* ---------- utilisateurs, économie ---------- */
const isAdmin = id => ADMINS.includes(String(id));
const isTg = id => /^\d+$/.test(String(id));
const byId = id => db.users[String(id)];
const bySlug = s => Object.values(db.users).find(u => u.slug && u.slug === String(s).toLowerCase());
const slugify = s => (String(s).normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-').slice(0, 24)) || 'user';
function uniqueSlug(nom, id) { let b = slugify(nom), s = b, i = 1; if (s === 'user') s = b = 'user' + String(id).slice(-4); while (bySlug(s)) s = b + '-' + (++i); return s; }
const newUser = (id, ref) => { const u = { id: String(id), slug: '', nom: '', bio: '', photo: '', reseaux: [], faq: [], portfolio: [], theme: {}, badge: { forme: 'sceau', couleur: '#1d9bf0', img: false, imgId: '' }, ent: {}, coins: COINS0, owned: {}, music: null, fondPerso: null, ref: ref || '', st: null, ts: Date.now() }; db.users[u.id] = u; migrate(); return u; };
const FEATS = [['posts', 'free', 0], ['stories', 'free', 0], ['reseaux', 'free', 0], ['fonds_base', 'free', 0], ['profil', 'free', 0], ['motif', 'p', PR.fx], ['orbite', 'p', PR.fx], ['cert', 'p', PR.cert], ['badge_style', 'p', 20], ['badge_img', 'p', 20], ['faq', 'p', 20], ['musique', 'p', 10], ['fond_perso', 'p', 10], ['fond_effets', 'p', 10], ['fond_video', 'p', 10], ['cadre_style', 'p', 10], ['cadre_cadrage', 'p', 5], ['police', 'p', 5], ['couleur_carte', 'p', 5], ['portfolio', 'p', 10], ['vente', 'p', 20], ['live', 'p', 10], ['pub_creer', 'p', 20], ['modele_liens', 'p', 10], ['stats', 'p', 10]];
const FEATP = FEATS.filter(f => f[1] === 'p').map(f => f[0]);
const FN = { posts: 'Publications', stories: 'Stories', reseaux: 'Réseaux sociaux', fonds_base: 'Fonds de base', profil: 'Profil de base', motif: 'Motif animé', orbite: 'Icônes autour de la photo', cert: 'Certification', badge_style: 'Styles de badge', badge_img: 'Image en badge', faq: 'FAQ', musique: 'Musique', fond_perso: 'Fond perso', fond_effets: 'Fonds animés', fond_video: 'Fonds vidéo', cadre_style: 'Styles de cadre', cadre_cadrage: 'Cadrage de la photo', police: 'Polices du nom', couleur_carte: 'Couleur du profil', portfolio: 'Portfolio', vente: 'Vente (bouton Acheter)', live: 'Live', pub_creer: 'Publicités', modele_liens: 'Liens des modèles', stats: 'Statistiques' };
const MODELS = [[1, 'Split Date'], [2, 'Good Morning'], [3, 'Violet Split'], [4, 'Soleil Split'], [5, 'Océan Split'], [6, 'Rouge Matin'], [7, 'Forêt Matin'], [8, 'Nuit Matin'], [9, 'Or Matin'], [10, 'Mono Split']];
const MODEL_PRIX = N('MODEL_PRIX', 200), AD_PRIX = N('AD_PRIX', 50), AD_JOURS = N('AD_JOURS', 7);
const ICONSET = ['phone', 'mail', 'globe', 'crown', 'game', 'bag', 'camera', 'music', 'whatsapp', 'telegram', 'instagram', 'x', 'facebook', 'tiktok', 'youtube', 'spotify', 'discord', 'github', 'linkedin', 'twitch', 'autre'];
const linkOk = v => /^https:\/\//i.test(v) ? httpsUrl(v) : /^tel:\+?\d{5,16}$/.test(v) || /^mailto:[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : '';
const fst = id => { const o = db.feats[id] || {}, f = FEATS.find(x => x[0] === id); return { on: o.on !== false, prix: o.prix != null ? o.prix : (f ? f[2] : 0) }; };
const mst = id => { const o = db.models[id] || {}; return { on: o.on !== false, prix: o.prix != null ? o.prix : MODEL_PRIX }; };
const has = (u, id) => { if (isAdmin(u.id)) return true; const f = FEATS.find(x => x[0] === id); if (!f) return false; if (f[1] === 'free') return true; return fst(id).on && u.owned.f.includes(id); };
const perks = u => { const o = Object.fromEntries(FEATP.map(id => [id, has(u, id)])); o.certif = o.cert; return o; };
const debit = (u, n) => { if (isAdmin(u.id)) return true; if (u.coins < n) return false; u.coins -= n; return true; };
const modelOk = (u, id) => { if (!id) return true; if (!MODELS.some(m => m[0] === id)) return false; if (isAdmin(u.id)) return true; const s = mst(id); return s.on && (s.prix === 0 || u.owned.models.includes(id)); };
const fondOk = (u, id) => {
  if (/^[0-4]$/.test(id)) return true; if (/^e[1-6]$/.test(id)) return has(u, 'fond_effets'); if (id === 'p') return !!u.fondPerso && has(u, 'fond_perso');
  const f = db.fonds.find(x => 'a' + x.id === id); if (!f) return false; if (f.type === 'video' && !has(u, 'fond_video')) return false; return f.prix === 0 || isAdmin(u.id) || u.owned.fonds.includes(f.id);
};
function achat(u, item) {
  let m = /^f:(\w+)$/.exec(item || '');
  if (m) { const id = m[1], f = FEATS.find(x => x[0] === id); if (!f || f[1] === 'free') return [false, 'inconnu']; if (!fst(id).on) return [false, 'off']; if (has(u, id)) return [true, 'deja']; if (!debit(u, fst(id).prix)) return [false, 'insuf']; u.owned.f.push(id); save(); return [true, 'feat']; }
  m = /^model:(\d+)$/.exec(item || '');
  if (m) { const id = +m[1]; if (!MODELS.some(x => x[0] === id)) return [false, 'inconnu']; if (!mst(id).on && !isAdmin(u.id)) return [false, 'off']; if (modelOk(u, id)) return [true, 'deja']; if (!debit(u, mst(id).prix)) return [false, 'insuf']; u.owned.models.push(id); save(); return [true, 'model']; }
  m = /^fond:(\d+)$/.exec(item || ''); const f = m && db.fonds.find(x => x.id === +m[1]);
  if (f) { if (f.prix === 0 || u.owned.fonds.includes(f.id) || isAdmin(u.id)) return [true, 'deja']; if (!debit(u, f.prix)) return [false, 'insuf']; u.owned.fonds.push(f.id); save(); return [true, 'fond']; }
  return [false, 'inconnu'];
}
function setMusic(u, fid, titre) { if (!has(u, 'musique')) return [false, 'premium:musique']; if (!debit(u, PR.music)) return [false, 'insuf']; u.music = { fid, titre: String(titre || 'Musique').slice(0, 60) }; save(); return [true, 'music']; }
function setFondPerso(u, type, fid) { if (!has(u, 'fond_perso')) return [false, 'premium:fond_perso']; if (type === 'video' && !has(u, 'fond_video')) return [false, 'premium:fond_video']; if (!debit(u, type === 'video' ? PR.fondVid : PR.fondImg)) return [false, 'insuf']; u.fondPerso = { type, fid }; u.theme.fond = 'p'; save(); return [true, 'fondp']; }
function cleanML(list) { const out = []; for (const x of Array.isArray(list) ? list : []) { const url = linkOk(String((x && x.url) || '').trim()), label = String((x && x.label) || '').trim().slice(0, 20); if (url && label) out.push({ icone: ICONSET.includes(x.icone) ? x.icone : 'autre', label, url }); } return out.slice(0, 8); }
/* publicités */
const adActive = a => a.status === 'on' && (!a.exp || a.exp > Date.now());
function pickAd(exclude) { const l = db.ads.filter(a => adActive(a) && a.uid !== exclude); return l.length ? l[Math.floor(Math.random() * l.length)] : null; }
function newAd(u, med, titre, lien, status) { const a = { id: ++db.aseq, uid: u.id, type: med.type, fid: med.fid, titre, lien, status, imp: 0, clicks: 0, ts: Date.now(), exp: status === 'on' && !isAdmin(u.id) ? Date.now() + AD_JOURS * 864e5 : 0 }; db.ads.push(a); save(); return a; }
const notify = (u, text, extra) => isTg(u.id) ? send(u.id, text, extra) : 0;
function createProfile(u, nom, reseaux) {
  u.nom = String(nom).trim().slice(0, 40); u.reseaux = reseaux; u.slug = uniqueSlug(u.nom, u.id); u.st = null;
  if (u.ref && !u.refPaid) { const inv = byId(u.ref) || bySlug(u.ref); u.refPaid = true; if (inv && inv.id !== u.id && inv.slug) { inv.coins += REF; u.coins += REFNEW; notify(inv, `🎉 <b>${esc(u.nom)}</b> vient de rejoindre Biozone grâce à vous !\n🪙 <b>+${REF} pièces</b> ajoutées. Solde : ${inv.coins}\nContinuez à inviter vos amis avec /inviter.`, { message_effect_id: FX.fete }); } }
  save(); return u;
}
const refLink = u => isTg(u.id) ? `https://t.me/${BOT}?start=ref_${u.id}` : `${BASE}/?ref=${u.slug}`;
const refMsg = u => `🎁 Rejoins-moi sur Biozone !\nCrée ta page de liens, publie tes stories, ton live et vends tes produits.\nEn t'inscrivant avec mon lien, tu reçois ${COINS0 + REFNEW} pièces offertes.\n${refLink(u)}`;

/* ---------- Telegram : appels et boutons colorés (style : primary = bleu, success = vert, danger = rouge) ---------- */
async function tg(method, body) {
  try { const r = await fetch(`${TG}/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return await r.json(); }
  catch (e) { return { ok: false, description: String(e) }; }
}
const send = (chat, text, extra) => tg('sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }, extra));
const kb = rows => ({ reply_markup: { inline_keyboard: rows } });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {});
const U = (text, url, style) => Object.assign({ text, url }, style ? { style } : {});
const WA = (text, style) => Object.assign({ text, web_app: { url: BASE + '/?app=1' } }, style ? { style } : {});
const MT = { pub: '📤 Publier', edit: '✏️ Personnaliser', page: '🌐 Ma page', shop: '🪙 Boutique', mod: '🎨 Modèles', fn: '⭐ Fonctions', inv: '🎁 Inviter', help: '❓ Aide' };
const MAIN = { reply_markup: { keyboard: [[{ text: MT.pub, style: 'success' }, { text: MT.edit, web_app: { url: BASE + '/?app=1' }, style: 'primary' }], [{ text: MT.page }, { text: MT.shop, style: 'primary' }], [{ text: MT.mod, style: 'primary' }, { text: MT.fn, style: 'primary' }], [{ text: MT.inv, style: 'success' }, { text: MT.help }]], resize_keyboard: true, is_persistent: true } };
const TXT2CMD = { [MT.pub]: 'publier', [MT.page]: 'monprofil', [MT.shop]: 'solde', [MT.mod]: 'modeles', [MT.fn]: 'fonctions', [MT.inv]: 'inviter', [MT.help]: 'aide' };
const siteBtn = u => U('🌐 Ma page', `${BASE}/u/${u.slug}`, 'primary');
const menuRows = u => [[siteBtn(u), WA('✏️ Personnaliser', 'success')], [B('📤 Publier', 'm:pub', 'success'), B('🗂 Mes posts', 'm:posts')], [B('🪙 Boutique', 'm:solde', 'primary'), B('🎁 Inviter', 'm:inv', 'success')]];
const invoice = (chat, stars) => tg('sendInvoice', { chat_id: chat, title: `${stars * PPE} pièces Biozone`, description: `Rechargez votre solde de ${stars * PPE} pièces.`, currency: 'XTR', payload: `coins:${stars}:${chat}`, prices: [{ label: 'Pièces', amount: stars }] });
const packRows = () => [PACKS.map(s => B(`⭐${s} → ${s * PPE} 🪙`, 'r:' + s, 'primary'))];

const shopRows = u => [[B('🎨 Modèles', 'm:mod', 'primary'), B('⭐ Fonctions', 'm:fn', 'primary')], ...packRows(), [B('🎁 Inviter un ami', 'm:inv', 'success')]];
const soldeTxt = u => `🪙 <b>Solde : ${u.coins} pièces</b>\n\n<b>Tarifs</b>\n🎵 Ajouter une musique : ${PR.music} 🪙\n🖼 Fond photo perso : ${PR.fondImg} 🪙\n🎬 Fond vidéo perso : ${PR.fondVid} 🪙\n🎨 Modèle d'écran : ${MODEL_PRIX} 🪙 (${MODEL_PRIX / PPE} ⭐)\n📢 Publicité (${AD_JOURS} jours) : ${AD_PRIX} 🪙\n⭐ Fonctions premium : voir /fonctions\n\n1 ⭐ = ${PPE} pièces. Invitez un ami : +${REF} 🪙.`;
const needFeat = (chat, u, id) => { const s = fst(id); return send(chat, s.on ? `🔒 <b>Fonction premium : ${FN[id]}</b>\nPrix : <b>${s.prix} 🪙</b> (une seule fois) · Solde : ${u.coins} 🪙` : `⛔ La fonction « ${FN[id]} » est désactivée pour le moment.`, s.on ? kb([[B(`🔓 Débloquer · ${s.prix} 🪙`, 'b:f:' + id, 'success'), B('➕ Recharger', 'm:solde', 'primary')]]) : undefined); };
async function failBuy(ans, chat, u, code) { if (code && code.startsWith('premium:')) { await ans('🔒 Fonction premium', true); return needFeat(chat, u, code.split(':')[1]); } return ans('🪙 Solde insuffisant', true); }
const fnText = u => { const P = perks(u); return '⭐ <b>Fonctions</b>\n<b>Gratuites</b> : ' + FEATS.filter(f => f[1] === 'free').map(f => FN[f[0]]).join(', ') + '\n\n<b>Premium</b> (' + FEATP.length + ')\n' + FEATP.map(id => { const s = fst(id); return `${P[id] ? '✅' : s.on ? '🔒' : '⛔'} ${FN[id]} · ${s.prix} 🪙`; }).join('\n'); };
const fnRows = (u, adm) => { if (adm) return FEATP.map(id => [B(`${fst(id).on ? '✅' : '⛔'} ${FN[id]} · ${fst(id).prix}`, 'ft:' + id, fst(id).on ? 'success' : 'danger')]); const L = FEATP.filter(id => !perks(u)[id] && fst(id).on), rows = []; for (let i = 0; i < L.length; i += 2) rows.push(L.slice(i, i + 2).map(id => B(`🔓 ${FN[id]} ${fst(id).prix}`, 'b:f:' + id, 'success'))); return rows; };
const modelsText = u => `🎨 <b>Modèles d'écran</b>\nUn écran en deux parties : panneau flou avec vos liens + votre image. ${MODEL_PRIX} 🪙 = ${MODEL_PRIX / PPE} ⭐ par modèle.\n\n` + MODELS.map(([id, n]) => { const s = mst(id); return `${modelOk(u, id) ? '✅' : s.on ? '🔒' : '⛔'} ${id}. ${n} · ${s.prix} 🪙 (${s.prix / PPE} ⭐)`; }).join('\n') + `\n\nActif : ${u.theme.modele ? MODELS.find(m => m[0] === u.theme.modele)[1] : 'aucun'}`;
const modelsRows = (u, adm) => { if (adm) return MODELS.map(([id, n]) => [B(`${mst(id).on ? '✅' : '⛔'} ${id}. ${n} · ${mst(id).prix}`, 'mt:' + id, mst(id).on ? 'success' : 'danger')]); const b = MODELS.filter(([id]) => modelOk(u, id) || mst(id).on).map(([id, n]) => modelOk(u, id) ? B('✅ ' + n, 'um:' + id, 'success') : B(`🔓 ${n} · ${mst(id).prix}`, 'bm:' + id, 'primary')), rows = []; for (let i = 0; i < b.length; i += 2) rows.push(b.slice(i, i + 2)); rows.push([B('✖ Aucun modèle', 'um:0', 'danger'), WA('✏️ Personnaliser', 'success')]); return rows; };
const HELP_PUB = '<b>Commandes publiques</b>\n/start : créer ou ouvrir ma page\n/aide : cette aide\n/voir pseudo : voir une page\n/prix : tarifs\n/id : identifiant du chat\n/apropos : à propos';
const HELP_PRIV = '\n\n<b>Commandes privées</b>\n/monprofil : mon lien et mes stats\n/app : personnaliser mon site\n/publier : photo ou vidéo (accueil, live, story, portfolio, fond, publicité)\n/mes_posts : vues, clics, suppression\n/modeles : modèles d\'écran (20 ⭐)\n/fonctions : fonctions premium\n/portfolio, /photo, /musique, /fond\n/solde, /recharger : pièces et boutique\n/inviter : mon lien de parrainage\n/bon CODE : utiliser un bon\n/mes_pubs : mes publicités\n/badge, /faq Question | Réponse';
const HELP_ADM = '\n\n<b>Commandes admin</b>\n/admin, /diagnostic, /stats, /utilisateurs\n/modeles : activer/désactiver les modèles, /modele_prix N prix\n/fonctions : activer/désactiver les fonctions, /fonction ID on|off|prix\n/pubs : publicités\n/canaux, /canal_ajouter ID LIEN [nom], /canal_id N ID, /canal_supprimer N\n/fonds, /fond_prix ID prix\n/donner ID fonction, /retirer ID fonction\n/pieces ID N, /creer_bon CODE pièces utilisations\n/bannir ID, /debannir ID, /diffuser texte\nApparence ou publicité : envoyez une photo/vidéo puis choisissez 🎨 ou 📢.';

/* ---------- canaux obligatoires ---------- */
let botId = 0; const alerted = {};
async function warnAdmins(key, text) { if (alerted[key] > Date.now() - 36e5) return; alerted[key] = Date.now(); for (const a of ADMINS) await send(a, text); }
const RIGHTS = 'Publier des messages, Modifier les messages des autres, Supprimer les messages des autres';
async function chk(id) {
  const r = await tg('getChatMember', { chat_id: id, user_id: botId }); if (!r.ok) return '❌ ' + esc(r.description);
  const m = r.result; if (m.status !== 'administrator' && m.status !== 'creator') return `⚠️ le bot n'est pas administrateur (${m.status})`;
  const miss = ['can_post_messages', 'can_edit_messages', 'can_delete_messages'].filter(k => k in m && !m[k]); return miss.length ? '⚠️ droits manquants : ' + miss.join(', ') : '✅ OK';
}
async function diag(chat) {
  const me = await tg('getMe'), wh = await tg('getWebhookInfo'), L = [`🤖 @${me.result ? me.result.username : '?'}`, 'Webhook : ' + (wh.result && wh.result.url ? '⚠️ ' + esc(wh.result.url) : 'aucun ✅'), 'Stockage : ' + (STORE ? await chk(STORE) : '❌ STORAGE_CHAT_ID non défini')];
  for (const c of db.channels) L.push(`${esc(c.nom)} : ` + (c.id ? await chk(c.id) : '⚠️ identifiant manquant'));
  L.push(`Base : ${Object.keys(db.users).length} comptes · sauvegarde ${lastMid ? 'faite ✅' : 'pas encore faite'}`); return send(chat, '🩺 <b>Diagnostic</b>\n' + L.join('\n'));
}
async function onChatMember(m) {
  const c = m.chat, n = m.new_chat_member; if (!n || c.type === 'private') return; const st = n.status;
  const r = ['can_post_messages', 'can_edit_messages', 'can_delete_messages'].filter(k => k in n).map(k => `${k.replace('can_', '').replace(/_/g, ' ')} : ${n[k] ? '✅' : '❌'}`).join('\n');
  const warn = c.type === 'channel' && st === 'administrator' && ['can_post_messages', 'can_edit_messages', 'can_delete_messages'].some(k => !n[k]) ? `\n⚠️ Activez : ${RIGHTS}.` : c.type === 'channel' && st !== 'administrator' && st !== 'left' && st !== 'kicked' ? `\n⚠️ Un canal exige que le bot soit administrateur (${RIGHTS}).` : '';
  await warnAdmins('cm' + c.id + st, `📍 <b>${esc(c.title || c.type)}</b> (${c.type})\nIdentifiant : <code>${c.id}</code>\nStatut du bot : ${st}${r ? '\n' + r : ''}${warn}\n\nCanal obligatoire : <code>/canal_ajouter ${c.id} LIEN Nom</code>\nStockage : STORAGE_CHAT_ID = <code>${c.id}</code>`);
}
const jc = {}, warned = {};
async function joined(uid) {
  if (isAdmin(uid) || jc[uid] > Date.now() - 6e5) return true; const miss = [];
  for (const c of db.channels) {
    if (!c.id) continue; const r = await tg('getChatMember', { chat_id: c.id, user_id: +uid });
    if (!r.ok) { if (!warned[c.id] || warned[c.id] < Date.now() - 36e5) { warned[c.id] = Date.now(); console.error(`⚠ Vérification impossible pour ${c.nom} (${c.id}) : ${r.description}. Le bot doit être administrateur.`); } continue; }
    const s = r.result.status; if (s === 'left' || s === 'kicked' || (s === 'restricted' && !r.result.is_member)) miss.push(c);
  }
  if (!miss.length) { jc[uid] = Date.now(); return true; } return miss;
}
const askJoin = chat => send(chat, '🔒 <b>Pour utiliser Biozone, rejoignez d\'abord nos canaux</b>\nPuis touchez « J\'ai rejoint ».', kb([...db.channels.map(c => [U('📢 ' + c.nom, c.url, 'primary')]), [B('✅ J\'ai rejoint', 'chk', 'success')]]));

/* ---------- messages ---------- */
const netKb = sel => { const rows = [], ks = Object.keys(NETS); for (let i = 0; i < ks.length; i += 3) rows.push(ks.slice(i, i + 3).map(k => B((sel.includes(k) ? '✅ ' : '') + NETS[k][0], 'n:' + k, sel.includes(k) ? 'success' : undefined))); rows.push([B(`Valider (${sel.length}/${RMAX})`, 'n:ok', sel.length >= RMIN ? 'success' : 'primary'), B('✖ Annuler', 'x:no', 'danger')]); return rows; };
const netMsg = sel => `📱 <b>Étape 2/3 : vos réseaux</b>\nChoisissez <b>${RMIN} à ${RMAX} réseaux</b> à afficher sur votre page, puis touchez « Valider ».`;
const askLink = (chat, st) => send(chat, `🔗 <b>Étape 3/3 : réseau ${st.i + 1}/${st.q.length} · ${NETS[st.q[st.i]][0]}</b>\nEnvoyez votre <b>@pseudo</b> ou le <b>lien</b> de votre profil.`, kb([[B('↩ Retour', 'l:back'), B('✖ Annuler', 'x:no', 'danger')]]));
async function startMsg(chat, u) {
  u.st = { k: 'nom' }; save();
  await send(chat, '👋', MAIN);
  return send(chat, `<b>Bienvenue sur Biozone</b>\n🎁 Vous recevez <b>${u.coins} pièces</b> pour démarrer.\n\n✍️ <b>Étape 1/3 : votre nom</b>\nComment voulez-vous apparaître ? Envoyez votre nom.`, kb([[B('✖ Annuler', 'x:no', 'danger')]]));
}
async function onMessage(m) {
  const chat = m.chat.id, from = m.from && m.from.id, priv = m.chat.type === 'private'; if (!from) return;
  let text = (m.text || '').trim(); if (/^\/id(@\w+)?$/.test(text)) return send(chat, `🆔 Identifiant de ce chat : <code>${chat}</code>`);
  if (db.banned.includes(String(from))) return;
  if (m.successful_payment) return paid(m);
  let u = byId(from);
  if (TXT2CMD[text]) text = '/' + TXT2CMD[text];
  if (priv && !text.startsWith('/start') && (u || text)) { const j = await joined(from); if (j !== true) return askJoin(chat); }
  if (text.startsWith('/')) { const [c0, ...rest] = text.split(/\s+/); return command(c0.slice(1).split('@')[0].toLowerCase(), rest.join(' '), chat, from, u, priv); }
  if (!priv) return;
  if (!u) { u = newUser(from); return startMsg(chat, u); }
  const st = u.st;
  if (st && st.k === 'nom' && text) { u.nom = text.slice(0, 40); u.st = { k: 'nets', sel: [] }; save(); return send(chat, netMsg([]), kb(netKb([]))); }
  if (st && st.k === 'link' && text) {
    const net = st.q[st.i], url = toUrl(net, text);
    if (!url) return send(chat, `⚠️ Lien non valide pour <b>${NETS[net][0]}</b>. Envoyez un @pseudo${NETS[net][1] ? '' : ' ou un lien https://...'} ou l'adresse de votre profil ${NETS[net][0]}.`);
    st.l.push({ type: net, url }); st.i++;
    if (st.i < st.q.length) { save(); return askLink(chat, st); }
    u.st = { k: 'confirm', res: st.l }; save();
    return send(chat, `✅ <b>Récapitulatif</b>\nNom : <b>${esc(u.nom)}</b>\n${st.l.map(r => `• ${NETS[r.type][0]} : ${esc(r.url)}`).join('\n')}\n\nTout est correct ?`, kb([[B('✅ Créer ma page', 'ok:go', 'success'), B('🔁 Recommencer', 'ok:redo', 'danger')]]));
  }
  if (st && st.k === 'adinfo') {
    const [titre, l0] = text.split('|').map(x => x.trim()), lien = httpsUrl(l0 || ''), adm = isAdmin(from); if (!titre || !lien) return send(chat, '⚠️ Format : <code>Titre | https://lien</code>');
    if (!adm && !debit(u, AD_PRIX)) { u.st = null; save(); return send(chat, `🪙 Solde insuffisant : une publicité coûte ${AD_PRIX} pièces pour ${AD_JOURS} jours.`, kb(packRows())); }
    const a = newAd(u, st.media, titre.slice(0, 60), lien, adm ? 'on' : 'pending'); u.st = null; save();
    if (adm) return send(chat, '📢 Publicité active.', kb([[B('🗑 Supprimer', 'ad:' + a.id, 'danger')]]));
    for (const id of ADMINS) await tg(a.type === 'video' ? 'sendVideo' : 'sendPhoto', Object.assign({ chat_id: id, [a.type === 'video' ? 'video' : 'photo']: a.fid, caption: `📢 <b>Nouvelle publicité #${a.id}</b>\n${esc(titre)}\n${esc(lien)}\nPar ${esc(u.nom)} (${u.id})`, parse_mode: 'HTML' }, kb([[B('✅ Approuver', 'ap:' + a.id, 'success'), B('❌ Refuser', 'rj:' + a.id, 'danger')]])));
    return send(chat, `📢 Publicité envoyée (${AD_PRIX} 🪙). Elle sera active après validation. Remboursement en cas de refus.`);
  }
  if (st && st.k === 'cap') { st.cap = text === '-' ? '' : text.slice(0, 200); st.k = 'vente'; save(); return send(chat, '🛍 <b>Voulez-vous vendre quelque chose avec cette publication ?</b>\nLe bouton « Acheter » exige un lien de paiement.', kb([[B('🛍 Vendre (lien de paiement)', 'p:oui', 'success'), B('📝 Simple publication', 'p:non', 'primary')]])); }
  if (st && st.k === 'prix') {
    const lien = httpsUrl((text.match(/https?:\/\/\S+/) || [''])[0]);
    if (!lien) return send(chat, '⚠️ Le <b>lien de paiement est obligatoire</b> (https://...). Exemple : <code>15€ https://pay.exemple.com/abc</code>');
    return publish(chat, u, st, text.replace(/https?:\/\/\S+/, '').trim().slice(0, 20), lien);
  }
  if (st && st.k === 'portinfo') {
    const [titre, desc, lien] = text.split('|').map(s => s.trim()); if (!titre) return send(chat, 'Format : <code>Titre | Description | lien (facultatif)</code>');
    if (u.portfolio.length >= PMAX) { u.st = null; return send(chat, `Maximum ${PMAX} éléments.`); }
    u.portfolio.push({ id: ++db.pseq, titre: titre.slice(0, 60), desc: (desc || '').slice(0, 200), lien: httpsUrl(lien || ''), fid: st.media.fid, type: st.media.type }); u.st = null; save();
    return send(chat, '🗂 Ajouté à votre portfolio.', kb([[siteBtn(u)]]));
  }
  if (st && st.k === 'fondnom') {
    const [nom, pr] = text.split('|').map(s => s.trim()), prix = Math.max(0, parseInt(pr || '0', 10) || 0); if (!nom) return send(chat, 'Format : <code>Nom | prix</code> (0 = gratuit)');
    const f = { id: ++db.fseq, nom: nom.slice(0, 30), type: st.media.type, fid: st.media.fid, prix }; db.fonds.push(f); u.st = null; save();
    return send(chat, `🎨 Apparence <b>${esc(f.nom)}</b> publiée (${prix ? prix + ' pièces' : 'gratuite'}).`, kb([[B('🗑 Supprimer', 'fd:' + f.id, 'danger')]]));
  }
  if (st && (st.k === 'photo' || st.k === 'badgeimg')) { if (!m.photo) return send(chat, 'Envoyez une image.'); return setImage(chat, u, st.k, m.photo[m.photo.length - 1].file_id); }
  if (st && st.k === 'musique') {
    const a = m.audio || m.voice || (m.document && /^audio\//.test(m.document.mime_type || '') ? m.document : null); if (!a) return send(chat, 'Envoyez un fichier audio (mp3, m4a, ogg).');
    u.st = { k: 'cmusique', fid: a.file_id, titre: a.title || a.file_name || 'Musique' }; save();
    return send(chat, `🎵 <b>${esc(u.st.titre)}</b>\nAjouter cette musique coûte <b>${PR.music} pièces</b> (solde : ${u.coins}).`, kb([[B('✅ Confirmer', 'c:music', 'success'), B('✖ Annuler', 'x:no', 'danger')]]));
  }
  const media = m.photo ? { type: 'photo', fid: m.photo[m.photo.length - 1].file_id } : m.video ? { type: 'video', fid: m.video.file_id } : m.animation ? { type: 'video', fid: m.animation.file_id } : null;
  if (media) {
    if (!u.slug) return send(chat, 'Terminez d\'abord la création de votre page avec /start.');
    u.st = { k: u.st && u.st.k === 'fondwait' ? 'cfond' : 'dest', media }; save();
    if (u.st.k === 'cfond') return send(chat, `🖼 Ce fond ${media.type === 'video' ? 'vidéo' : 'photo'} coûte <b>${media.type === 'video' ? PR.fondVid : PR.fondImg} pièces</b> (solde : ${u.coins}).`, kb([[B('✅ Confirmer', 'c:fond', 'success'), B('✖ Annuler', 'x:no', 'danger')]]));
    const rows = [[B('🏠 Accueil', 'd:home', 'success'), B('🔴 Live', 'd:live', 'danger'), B('📖 Story', 'd:story', 'primary')], [B('🗂 Portfolio', 'd:port'), B(`🖼 Mon fond (${media.type === 'video' ? PR.fondVid : PR.fondImg} 🪙)`, 'd:fondp')]];
    rows.push([B('📢 Publicité', 'd:pub', 'primary')]);
    if (isAdmin(from)) rows.push([B('🎨 Apparence publique (admin)', 'd:fond', 'primary')]); rows.push([B('✖ Annuler', 'd:no', 'danger')]);
    return send(chat, '📌 <b>Où publier ?</b>', kb(rows));
  }
  return send(chat, 'Utilisez les boutons du menu en bas, ou envoyez une photo ou vidéo pour publier.', MAIN);
}
async function setImage(chat, u, k, fid) {
  if (k === 'photo') u.photo = fid; else { u.badge.imgId = fid; u.badge.img = true; }
  u.st = null; save(); return send(chat, k === 'photo' ? '✅ Photo de profil mise à jour.' : '✅ Badge image enregistré. Activez-le dans Personnaliser.', Object.assign(kb(menuRows(u)), { message_effect_id: FX.coeur }));
}
async function publish(chat, u, st, prix, lien) {
  const p = { id: ++db.seq, uid: u.id, type: st.media.type, fid: st.media.fid, dest: st.dest, cap: st.cap || '', prix: prix || '', lien: lien || '', likes: 0, views: 0, clicks: 0, ts: Date.now() };
  db.posts.push(p); u.st = null; save();
  return send(chat, `✅ <b>Publié ${{ home: 'sur votre accueil', live: 'dans votre Live', story: 'en story (24 h)' }[p.dest]} !</b>${lien ? '\n🛍 Bouton « Acheter » actif.' : ''}`, Object.assign(kb([[siteBtn(u)], [B('📤 Publier encore', 'm:pub', 'success')]]), { message_effect_id: FX.fete }));
}
async function paid(m) {
  const [what, stars, id] = (m.successful_payment.invoice_payload || '').split(':'), u = byId(id || m.from.id);
  if (!u || what !== 'coins' || !PACKS.includes(+stars)) return;
  u.coins += +stars * PPE; save(); return send(m.chat.id, `⭐ Merci ! <b>+${+stars * PPE} pièces</b>. Nouveau solde : ${u.coins} pièces.`, Object.assign(kb(shopRows(u)), { message_effect_id: FX.coeur }));
}

/* ---------- commandes ---------- */
async function command(cmd, arg, chat, from, u, priv) {
  const adm = isAdmin(from);
  if (cmd === 'start') {
    if (!u) { const m = /^ref_(\w+)$/.exec(arg); u = newUser(from, m ? m[1] : ''); }
    const j = await joined(from); if (j !== true) return askJoin(chat);
    if (!u.slug) return startMsg(chat, u);
    if (arg === 'photo') { u.st = { k: 'photo' }; save(); return send(chat, '📷 Envoyez la nouvelle photo de profil.'); }
    await send(chat, `👋 Bon retour <b>${esc(u.nom)}</b> !\n🪙 ${u.coins} pièces`, MAIN); return send(chat, 'Que voulez-vous faire ?', kb(menuRows(u)));
  }
  if (cmd === 'aide' || cmd === 'help') return send(chat, HELP_PUB + (u ? HELP_PRIV : '') + (adm ? HELP_ADM : ''));
  if (cmd === 'apropos') return send(chat, '<b>Biozone</b> : votre page, vos stories, votre live, votre portfolio et votre boutique, publiés depuis Telegram ou le site.\n' + BASE);
  if (cmd === 'prix') return send(chat, u ? soldeTxt(u) : `1 ⭐ = ${PPE} pièces. Inscription : ${COINS0} pièces offertes. Musique ${PR.music}, fond photo ${PR.fondImg}, fond vidéo ${PR.fondVid}.`);
  if (cmd === 'voir') { const t = bySlug(arg.replace('@', '').trim()); return send(chat, t ? `${BASE}/u/${t.slug}` : 'Page introuvable.'); }
  if (!priv && !adm) return;
  if (adm && ['admin', 'fonction', 'modele_prix', 'pubs', 'diagnostic', 'stats', 'utilisateurs', 'fonds', 'fond_prix', 'donner', 'retirer', 'pieces', 'bannir', 'debannir', 'diffuser', 'canaux', 'canal_ajouter', 'canal_id', 'canal_supprimer', 'creer_bon'].includes(cmd)) return admin(cmd, arg, chat);
  if (!u || !u.slug) return send(chat, 'Créez d\'abord votre page avec /start.');
  if (cmd === 'modeles') return send(chat, modelsText(u), kb(modelsRows(u, adm)));
  if (cmd === 'fonctions') return send(chat, fnText(u), kb(fnRows(u, adm)));
  if (cmd === 'mes_pubs') { const l = db.ads.filter(a => a.uid === u.id); return send(chat, l.length ? '📢 <b>Mes publicités</b>\n' + l.map(a => `#${a.id} ${esc(a.titre)} · ${a.status}${a.exp ? ' · jusqu\'au ' + new Date(a.exp).toLocaleDateString('fr-FR') : ''} · 👁${a.imp} 🛒${a.clicks}`).join('\n') : 'Aucune publicité. Envoyez une photo/vidéo puis 📢 Publicité.'); }
  if (cmd === 'monprofil') { const l = db.posts.filter(p => p.uid === u.id); return send(chat, `<b>${esc(u.nom)}</b>\n${BASE}/u/${u.slug}\n📌 ${l.length} publication(s) · 👁 ${l.reduce((a, p) => a + p.views, 0)} vues · 🛒 ${l.reduce((a, p) => a + p.clicks, 0)} clics · ❤ ${l.reduce((a, p) => a + p.likes, 0)}\n🪙 ${u.coins} pièces`, kb(menuRows(u))); }
  if (cmd === 'app') return send(chat, 'Ouvrez Biozone :', kb([[WA('✏️ Personnaliser', 'success')]]));
  if (cmd === 'publier') return send(chat, '📤 Envoyez une <b>photo</b> ou une <b>vidéo</b>, je vous demanderai où la publier.');
  if (cmd === 'photo') { u.st = { k: 'photo' }; save(); return send(chat, '📷 Envoyez la nouvelle photo de profil.'); }
  if (cmd === 'solde' || cmd === 'boutique') return send(chat, soldeTxt(u), kb(shopRows(u)));
  if (cmd === 'recharger') return send(chat, `➕ <b>Recharger vos pièces</b> (1 ⭐ = ${PPE} pièces)`, kb(packRows()));
  if (cmd === 'inviter') return send(chat, `🎁 <b>Invitez vos amis, gagnez des pièces !</b>\nPour chaque ami qui crée sa page avec votre lien, vous gagnez <b>${REF} pièces</b> et lui reçoit ${REFNEW} pièces en plus.\n\n🔗 <code>${refLink(u)}</code>`, kb([[U('📨 Envoyer à un ami', `https://t.me/share/url?url=${encodeURIComponent(refLink(u))}&text=${encodeURIComponent(refMsg(u).split('\n').slice(0, 3).join('\n'))}`, 'success')]]));
  if (cmd === 'bon') {
    const c = db.codes[arg.trim().toUpperCase()]; if (!arg.trim()) return send(chat, 'Format : <code>/bon CODE</code>');
    if (!c || c.left <= 0 || c.used.includes(u.id)) return send(chat, '❌ Bon invalide, déjà utilisé ou épuisé.');
    c.left--; c.used.push(u.id); u.coins += c.pieces; save(); return send(chat, `🎉 Bon validé ! <b>+${c.pieces} pièces</b>. Solde : ${u.coins}`, { message_effect_id: FX.fete });
  }
  if (cmd === 'musique' && !has(u, 'musique')) return needFeat(chat, u, 'musique');
  if (cmd === 'fond' && !has(u, 'fond_perso')) return needFeat(chat, u, 'fond_perso');
  if (cmd === 'badge' && !has(u, 'cert')) return needFeat(chat, u, 'cert');
  if (cmd === 'badge' && !has(u, 'badge_img')) return needFeat(chat, u, 'badge_img');
  if (cmd === 'faq' && !has(u, 'faq')) return needFeat(chat, u, 'faq');
  if (cmd === 'musique') {
    if (arg === 'supprimer') { u.music = null; save(); return send(chat, '🗑 Musique supprimée.'); }
    u.st = { k: 'musique' }; save(); return send(chat, `🎵 Envoyez votre fichier audio (mp3, m4a, ogg). Coût : <b>${PR.music} pièces</b>. <code>/musique supprimer</code> pour l'enlever.`);
  }
  if (cmd === 'fond') { u.st = { k: 'fondwait' }; save(); return send(chat, `🖼 Envoyez la <b>photo</b> (${PR.fondImg} 🪙) ou la <b>vidéo</b> (${PR.fondVid} 🪙) qui servira de fond à votre page.`); }
  if (cmd === 'portfolio') {
    const l = u.portfolio; await send(chat, `🗂 <b>Portfolio</b> (${l.length}/${PMAX})\nPour ajouter : envoyez une photo/vidéo puis « 🗂 Portfolio ».`, l.length ? kb(l.map(p => [B('🗑 ' + p.titre.slice(0, 30), 'pd:' + p.id, 'danger')])) : undefined); return;
  }
  if (cmd === 'badge') { if (!perks(u).certif) return send(chat, `🔒 Le badge image nécessite la certification (${PR.cert} 🪙).`, kb([[B(`🏅 Certification ${PR.cert} 🪙`, 'b:cert', 'success')]])); u.st = { k: 'badgeimg' }; save(); return send(chat, '🏷 Envoyez l\'image de votre badge.'); }
  if (cmd === 'mes_posts') return listPosts(chat, u);
  if (cmd === 'faq') {
    if (!perks(u).faq) return send(chat, '🔒 La FAQ est une fonction premium (activée par l\'admin).');
    if (arg === 'vider') { u.faq = []; save(); return send(chat, '🗑 FAQ vidée.'); }
    const [q, a] = arg.split('|').map(s => s.trim()); if (!q || !a) return send(chat, 'Format : <code>/faq Question | Réponse</code>'); if (u.faq.length >= 10) return send(chat, 'Maximum 10 questions.');
    u.faq.push({ q: q.slice(0, 100), a: a.slice(0, 300) }); save(); return send(chat, '✅ Question ajoutée.');
  }
  return send(chat, 'Commande inconnue. /aide');
}
function listPosts(chat, u) {
  const l = db.posts.filter(p => p.uid === u.id).slice(-8).reverse(); if (!l.length) return send(chat, 'Aucune publication.');
  return send(chat, '🗂 <b>Vos dernières publications</b>\n👁 vues · 🛒 clics · ❤ likes\nTouchez pour supprimer.', kb(l.map(p => [B(`🗑 #${p.id} ${p.dest} · 👁${p.views} 🛒${p.clicks} ❤${p.likes}`, 'del:' + p.id, 'danger')])));
}
async function admin(cmd, arg, chat) {
  const a = arg.split(/\s+/), tgt = () => byId(a[0]) || bySlug(a[0] || '');
  if (cmd === 'admin') return send(chat, '🛠 <b>Panneau admin</b>', kb([[B('📊 Stats', 'a:stats', 'primary'), B('👥 Inscrits', 'a:users', 'primary')], [B('🎨 Apparences', 'a:fonds', 'success'), B('📢 Canaux obligatoires', 'a:canaux', 'success')]]));
  if (cmd === 'fonction') { const id = a[0], f = FEATS.find(x => x[0] === id); if (!f || f[1] === 'free') return send(chat, 'Format : /fonction ID on|off|prix\nFonctions : ' + FEATP.join(', ')); const o = db.feats[id] = db.feats[id] || {}; if (a[1] === 'on') o.on = true; else if (a[1] === 'off') o.on = false; else if (/^\d+$/.test(a[1] || '')) o.prix = +a[1]; else return send(chat, 'Format : /fonction ID on|off|prix'); save(); return send(chat, `OK : ${FN[id]} → ${fst(id).on ? 'actif' : 'désactivé'} · ${fst(id).prix} 🪙`); }
  if (cmd === 'modele_prix') { const id = +a[0]; if (!MODELS.some(m => m[0] === id) || !(+a[1] >= 0)) return send(chat, 'Format : /modele_prix N prix'); const o = db.models[id] = db.models[id] || {}; o.prix = Math.floor(+a[1]); save(); return send(chat, `OK : modèle ${id} → ${o.prix} 🪙`); }
  if (cmd === 'pubs') { const l = db.ads.slice(-10).reverse(); return l.length ? send(chat, '📢 <b>Publicités</b>\n' + l.map(x => `#${x.id} ${esc(x.titre)} · ${x.status}${x.exp ? ' · exp ' + new Date(x.exp).toLocaleDateString('fr-FR') : ''} · 👁${x.imp} 🛒${x.clicks}`).join('\n'), kb(l.map(x => [B(`${x.status === 'on' ? '⏸' : '▶️'} #${x.id}`, 'at:' + x.id, x.status === 'on' ? 'primary' : 'success'), B('🗑 #' + x.id, 'ad:' + x.id, 'danger')]))) : send(chat, 'Aucune publicité.'); }
  if (cmd === 'donner' || cmd === 'retirer') { const t = tgt(), f = a[1]; if (!t || !FEATP.includes(f)) return send(chat, `Format : /${cmd} ID fonction\nFonctions : ${FEATP.join(', ')}`); if (cmd === 'donner') { if (!t.owned.f.includes(f)) t.owned.f.push(f); } else t.owned.f = t.owned.f.filter(x => x !== f); save(); return send(chat, `OK : ${t.nom} → ${FN[f]} ${cmd === 'donner' ? 'activée' : 'retirée'}`); }
  if (cmd === 'diagnostic') return diag(chat);
  if (cmd === 'stats') return send(chat, statsText());
  if (cmd === 'utilisateurs') return send(chat, usersText());
  if (cmd === 'fonds') return fondsList(chat);
  if (cmd === 'canaux') return canauxList(chat);
  if (cmd === 'canal_ajouter') {
    if (db.channels.length >= 5) return send(chat, 'Maximum 5 canaux. Supprimez-en un avec /canal_supprimer N.');
    const url = httpsUrl(a[1] || ''); if (!a[0] || !url) return send(chat, 'Format : <code>/canal_ajouter ID_ou_@canal https://t.me/lien Nom</code>\nPour obtenir l\'ID : ajoutez le bot comme administrateur du groupe/canal puis envoyez /id dedans.');
    db.channels.push({ nom: (a.slice(2).join(' ') || 'Canal ' + (db.channels.length + 1)).slice(0, 30), id: a[0] === '-' ? '' : a[0], url }); save(); return canauxList(chat);
  }
  if (cmd === 'canal_id') { const c = db.channels[+a[0] - 1]; if (!c || !a[1]) return send(chat, 'Format : /canal_id N ID'); c.id = a[1]; save(); return canauxList(chat); }
  if (cmd === 'canal_supprimer') { const i = +a[0] - 1; if (!db.channels[i]) return send(chat, 'Format : /canal_supprimer N'); db.channels.splice(i, 1); save(); return canauxList(chat); }
  if (cmd === 'creer_bon') { const code = (a[0] || '').toUpperCase(), n = parseInt(a[1], 10), k = parseInt(a[2], 10) || 1; if (!/^[A-Z0-9_-]{3,20}$/.test(code) || !(n > 0)) return send(chat, 'Format : /creer_bon CODE pièces utilisations'); db.codes[code] = { pieces: n, left: k, used: [] }; save(); return send(chat, `🎟 Bon <code>${code}</code> : +${n} pièces, ${k} utilisation(s).`); }
  if (cmd === 'fond_prix') { const f = db.fonds.find(x => x.id === +a[0]); if (!f || !(+a[1] >= 0)) return send(chat, 'Format : /fond_prix ID prix'); f.prix = Math.floor(+a[1]); save(); return send(chat, `OK : ${f.nom} → ${f.prix ? f.prix + ' pièces' : 'gratuit'}`); }
  if (cmd === 'donner' || cmd === 'retirer') { const t = tgt(); if (!t || !['certif', 'faq'].includes(a[1])) return send(chat, `Format : /${cmd} ID certif|faq`); t.ent[a[1]] = cmd === 'donner'; save(); return send(chat, `OK : ${t.nom} → ${a[1]} ${cmd === 'donner' ? 'activé' : 'retiré'}`); }
  if (cmd === 'pieces') { const t = tgt(), n = parseInt(a[1], 10); if (!t || !n) return send(chat, 'Format : /pieces ID N'); t.coins = Math.max(0, t.coins + n); save(); return send(chat, `OK : ${t.nom} a ${t.coins} pièces`); }
  if (cmd === 'bannir' || cmd === 'debannir') { const id = String(a[0]); db.banned = db.banned.filter(x => x !== id); if (cmd === 'bannir') db.banned.push(id); save(); return send(chat, 'OK'); }
  if (cmd === 'diffuser') { if (!arg) return send(chat, 'Format : /diffuser texte'); let n = 0; for (const u of Object.values(db.users)) { if (u.slug && isTg(u.id) && !db.banned.includes(u.id)) { await send(u.id, arg); n++; await sleep(60); } } return send(chat, `📢 Envoyé à ${n} utilisateurs.`); }
}
const fondsList = chat => db.fonds.length ? send(chat, '🎨 <b>Apparences publiées</b>', kb(db.fonds.map(f => [B(`🗑 #${f.id} ${f.nom} · ${f.prix ? f.prix + ' 🪙' : 'gratuit'}`, 'fd:' + f.id, 'danger')]))) : send(chat, 'Aucune apparence publiée. Envoyez une photo ou vidéo puis 🎨.');
const canauxList = chat => send(chat, '📢 <b>Canaux obligatoires</b> (' + db.channels.length + '/5)\n' + (db.channels.map((c, i) => `${i + 1}. ${esc(c.nom)} · ${c.id ? '<code>' + esc(c.id) + '</code> ✅ vérifié' : '⚠️ ID manquant : /canal_id ' + (i + 1) + ' ID'}`).join('\n') || 'Aucun') + '\n\nAjouter : /canal_ajouter ID LIEN Nom\nID : ajoutez le bot comme administrateur du groupe ou canal, puis envoyez /id dedans.', kb(db.channels.map((c, i) => [B('🗑 ' + c.nom, 'cs:' + i, 'danger')])));
const statsText = () => { const us = Object.values(db.users).filter(u => u.slug); return `📊 <b>Stats</b>\nUtilisateurs : ${us.length} (web : ${us.filter(u => !isTg(u.id)).length})\nPublications : ${db.posts.length}\nVues : ${db.posts.reduce((a, p) => a + p.views, 0)} · Clics : ${db.posts.reduce((a, p) => a + p.clicks, 0)}\nApparences : ${db.fonds.length}\nSauvegarde Telegram : ${STORE ? 'active' : 'NON configurée'}`; };
const usersText = () => '👥 <b>Derniers inscrits</b>\n' + (Object.values(db.users).filter(u => u.slug).slice(-15).reverse().map(u => `${esc(u.nom)} · <code>${u.id}</code> · ${u.slug}`).join('\n') || 'Aucun');

/* ---------- boutons ---------- */
async function onCallback(q) {
  const from = q.from.id, chat = q.message && q.message.chat.id, mid = q.message && q.message.message_id, d = q.data || '', u = byId(from);
  const ans = (text, alert) => tg('answerCallbackQuery', { callback_query_id: q.id, text, show_alert: !!alert });
  const edit = (text, rows) => tg('editMessageText', Object.assign({ chat_id: chat, message_id: mid, text, parse_mode: 'HTML', disable_web_page_preview: true }, rows ? kb(rows) : {}));
  if (db.banned.includes(String(from))) return ans();
  if (d === 'chk') { delete jc[from]; const j = await joined(from); if (j !== true) return ans('❌ Vous n\'avez pas encore rejoint tous les canaux.', true); await ans('✅ Merci !'); await edit('✅ <b>Merci d\'avoir rejoint !</b>'); return u && u.slug ? send(chat, 'Que voulez-vous faire ?', Object.assign(kb(menuRows(u)), MAIN)) : u ? startMsg(chat, u) : send(chat, 'Envoyez /start pour créer votre page.'); }
  if (!u) return ans('Utilisez /start');
  if (!d.startsWith('a:') && !d.startsWith('cs:') && !d.startsWith('fd:')) { const j = await joined(from); if (j !== true) { await ans('🔒 Rejoignez d\'abord nos canaux', true); return askJoin(chat); } }
  if (d === 'x:no') { u.st = null; save(); await ans('Annulé'); return edit('✖ Annulé.'); }
  if (d.startsWith('n:') && u.st && u.st.k === 'nets') {
    const k = d.slice(2), s = u.st.sel;
    if (k === 'ok') {
      if (s.length < RMIN) return ans(`Choisissez au moins ${RMIN} réseaux (${s.length} choisi${s.length > 1 ? 's' : ''}).`, true);
      u.st = { k: 'link', q: s.slice(), i: 0, l: [] }; save(); await ans('👍'); await edit(`📱 Réseaux choisis : ${s.map(x => NETS[x][0]).join(', ')}`); return askLink(chat, u.st);
    }
    if (!NETS[k]) return ans();
    if (s.includes(k)) s.splice(s.indexOf(k), 1); else if (s.length >= RMAX) return ans(`Maximum ${RMAX} réseaux.`, true); else s.push(k);
    save(); await ans((s.includes(k) ? '✅ ' : '➖ ') + NETS[k][0]); return tg('editMessageReplyMarkup', Object.assign({ chat_id: chat, message_id: mid }, kb(netKb(s))));
  }
  if (d === 'l:back' && u.st && u.st.k === 'link') { const st = u.st; if (st.i > 0) { st.i--; st.l.pop(); save(); await ans('↩'); return askLink(chat, st); } u.st = { k: 'nets', sel: st.q.slice() }; save(); await ans('↩'); return send(chat, netMsg(u.st.sel), kb(netKb(u.st.sel))); }
  if (d === 'ok:redo' && u.st && u.st.k === 'confirm') { u.st = { k: 'nets', sel: [] }; save(); await ans('🔁'); return send(chat, netMsg([]), kb(netKb([]))); }
  if (d === 'ok:go' && u.st && u.st.k === 'confirm') {
    createProfile(u, u.nom, u.st.res); await ans('🎉'); await edit('✅ Page créée !');
    return send(chat, `🎉 <b>Votre page est prête !</b>\n${BASE}/u/${u.slug}\n\nPartagez ce lien : toute personne qui l'ouvre voit uniquement votre page.\n🪙 Solde : ${u.coins} pièces`, Object.assign(kb(menuRows(u)), { message_effect_id: FX.fete }));
  }
  if (u.st && u.st.k === 'dest' && ['d:live', 'd:port', 'd:fondp', 'd:pub'].includes(d)) {
    const need = d === 'd:live' ? (has(u, 'live') ? null : 'live') : d === 'd:port' ? (has(u, 'portfolio') ? null : 'portfolio') : d === 'd:pub' ? (has(u, 'pub_creer') ? null : 'pub_creer') : (!has(u, 'fond_perso') ? 'fond_perso' : u.st.media.type === 'video' && !has(u, 'fond_video') ? 'fond_video' : null);
    if (need) { await ans('🔒 Fonction premium', true); return needFeat(chat, u, need); }
    if (d === 'd:pub') { u.st.k = 'adinfo'; save(); await ans('📢'); return edit(`📢 <b>Publicité</b>${isAdmin(from) ? '' : ` : ${AD_PRIX} 🪙 pour ${AD_JOURS} jours`}\nEnvoyez : <code>Titre | https://lien</code>`); }
  }
  if (d === 'p:oui' && u.st && u.st.k === 'vente' && !has(u, 'vente')) { await ans('🔒 Fonction premium', true); return needFeat(chat, u, 'vente'); }
  if (d === 'm:mod') { await ans('🎨'); return send(chat, modelsText(u), kb(modelsRows(u, isAdmin(from)))); }
  if (d === 'm:fn') { await ans('⭐'); return send(chat, fnText(u), kb(fnRows(u, isAdmin(from)))); }
  if (d.startsWith('um:')) { const id = +d.slice(3); if (!modelOk(u, id)) return ans('🔒 Modèle verrouillé', true); u.theme.modele = id; save(); await ans(id ? '✅ Modèle appliqué' : '✅ Modèle retiré'); return send(chat, id ? `🎨 Modèle <b>${esc(MODELS.find(m => m[0] === id)[1])}</b> appliqué. Personnalisez l'image et les liens dans l'app.` : '🎨 Modèle retiré.', kb([[siteBtn(u), WA('✏️ Personnaliser', 'success')]])); }
  if (d.startsWith('bm:')) { const id = +d.slice(3), [ok, code] = achat(u, 'model:' + id); if (!ok) { await ans(code === 'insuf' ? '🪙 Solde insuffisant' : 'Indisponible', true); return code === 'insuf' ? send(chat, '➕ Rechargez vos pièces :', kb(packRows())) : 0; } u.theme.modele = id; save(); await ans('✅ Modèle débloqué'); return send(chat, `🎉 Modèle débloqué et appliqué ! Solde : ${u.coins} 🪙`, Object.assign(kb([[siteBtn(u), WA('✏️ Personnaliser', 'success')]]), { message_effect_id: FX.fete })); }
  if (d.startsWith('mt:') && isAdmin(from)) { const id = +d.slice(3), o = db.models[id] = db.models[id] || {}; o.on = o.on === false; save(); await ans(o.on === false ? '⛔ Désactivé' : '✅ Activé'); return tg('editMessageReplyMarkup', Object.assign({ chat_id: chat, message_id: mid }, kb(modelsRows(u, true)))); }
  if (d.startsWith('ft:') && isAdmin(from)) { const id = d.slice(3); if (!FEATP.includes(id)) return ans(); const o = db.feats[id] = db.feats[id] || {}; o.on = o.on === false; save(); await ans(o.on === false ? '⛔ Désactivée' : '✅ Activée'); return tg('editMessageReplyMarkup', Object.assign({ chat_id: chat, message_id: mid }, kb(fnRows(u, true)))); }
  if ((d.startsWith('ap:') || d.startsWith('rj:')) && isAdmin(from)) {
    const a = db.ads.find(x => x.id === +d.slice(3)); if (!a || a.status !== 'pending') return ans('Déjà traité'); const ow = byId(a.uid);
    if (d[0] === 'a') { a.status = 'on'; a.exp = Date.now() + AD_JOURS * 864e5; save(); await ans('✅ Approuvée'); if (ow) notify(ow, `📢 Votre publicité « ${esc(a.titre)} » est <b>active</b> pendant ${AD_JOURS} jours.`); }
    else { a.status = 'off'; if (ow) ow.coins += AD_PRIX; save(); await ans('❌ Refusée'); if (ow) notify(ow, `📢 Votre publicité « ${esc(a.titre)} » a été refusée. ${AD_PRIX} 🪙 remboursées.`); }
    return tg('editMessageReplyMarkup', { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
  }
  if (d.startsWith('at:') && isAdmin(from)) { const a = db.ads.find(x => x.id === +d.slice(3)); if (!a) return ans('Introuvable'); a.status = a.status === 'on' ? 'off' : 'on'; if (a.status === 'on' && a.exp && a.exp < Date.now()) a.exp = Date.now() + AD_JOURS * 864e5; save(); await ans(a.status === 'on' ? '▶️ Active' : '⏸ En pause'); return command('pubs', '', chat, from, u, true); }
  if (d.startsWith('ad:')) { const i = db.ads.findIndex(x => x.id === +d.slice(3) && (isAdmin(from) || x.uid === u.id)); if (i < 0) return ans('Introuvable'); db.ads.splice(i, 1); save(); return ans('🗑 Supprimée'); }
  if (d.startsWith('d:') && u.st && u.st.k === 'dest') {
    const x = d.slice(2), med = u.st.media;
    if (x === 'no') { u.st = null; save(); await ans('Annulé'); return edit('✖ Publication annulée.'); }
    if (x === 'fond') { if (!isAdmin(from)) return ans('Réservé aux admins', true); u.st.k = 'fondnom'; save(); await ans('🎨'); return edit('🎨 <b>Nom et prix de l\'apparence ?</b>\nFormat : <code>Nom | prix</code> (0 = gratuit)'); }
    if (x === 'fondp') { const p = med.type === 'video' ? PR.fondVid : PR.fondImg; u.st.k = 'cfond'; save(); await ans('🖼'); return edit(`🖼 Ce fond ${med.type === 'video' ? 'vidéo' : 'photo'} coûte <b>${p} pièces</b> (solde : ${u.coins}).`, [[B('✅ Confirmer', 'c:fond', 'success'), B('✖ Annuler', 'x:no', 'danger')]]); }
    if (x === 'port') { u.st.k = 'portinfo'; save(); await ans('🗂'); return edit('🗂 <b>Portfolio</b>\nEnvoyez : <code>Titre | Description | lien (facultatif)</code>'); }
    u.st.dest = x; u.st.k = 'cap'; save(); await ans({ home: '🏠 Accueil', live: '🔴 Live', story: '📖 Story' }[x]); return edit('✍️ <b>Titre ou description ?</b>\nEnvoyez le texte (ou <code>-</code> pour passer).');
  }
  if (d.startsWith('c:') && u.st) {
    if (d === 'c:music' && u.st.k === 'cmusique') { const [ok, code] = setMusic(u, u.st.fid, u.st.titre); if (!ok) return failBuy(ans, chat, u, code); u.st = null; save(); await ans('✅ Musique ajoutée'); return edit(`🎵 Musique ajoutée. Solde : ${u.coins} 🪙`, [[siteBtn(u)]]); }
    if (d === 'c:fond' && u.st.k === 'cfond') { const [ok, code] = setFondPerso(u, u.st.media.type, u.st.media.fid); if (!ok) return failBuy(ans, chat, u, code); u.st = null; save(); await ans('✅ Fond appliqué'); return edit(`🖼 Fond appliqué. Solde : ${u.coins} 🪙`, [[siteBtn(u)]]); }
    return ans();
  }
  if (d.startsWith('p:') && u.st && u.st.k === 'vente') {
    if (d === 'p:non') { await ans('📝'); await edit('📝 Publication simple.'); return publish(chat, u, u.st, '', ''); }
    u.st.k = 'prix'; save(); await ans('🛍'); return edit('🛍 <b>Prix et lien de paiement</b>\nEnvoyez le prix puis le <b>lien de paiement obligatoire</b> (panier, page de paiement...).\nExemple : <code>15€ https://pay.exemple.com/abc</code>\nLe visiteur paie via ce lien pour accéder à votre produit.');
  }
  if (d.startsWith('del:')) { const i = db.posts.findIndex(p => p.id === +d.slice(4) && p.uid === u.id); if (i < 0) return ans('Introuvable'); db.posts.splice(i, 1); save(); await ans('🗑 Supprimé'); return listPosts(chat, u); }
  if (d.startsWith('pd:')) { const i = u.portfolio.findIndex(p => p.id === +d.slice(3)); if (i < 0) return ans('Introuvable'); u.portfolio.splice(i, 1); save(); await ans('🗑 Supprimé'); return edit('🗂 Élément supprimé. /portfolio pour voir la suite.'); }
  if (d.startsWith('fd:') && isAdmin(from)) { const i = db.fonds.findIndex(f => f.id === +d.slice(3)); if (i < 0) return ans('Introuvable'); db.fonds.splice(i, 1); save(); await ans('🗑 Supprimée'); return fondsList(chat); }
  if (d.startsWith('cs:') && isAdmin(from)) { db.channels.splice(+d.slice(3), 1); save(); await ans('🗑 Supprimé'); return canauxList(chat); }
  if (d === 'm:pub') { await ans('📤'); return send(chat, '📤 Envoyez une <b>photo</b> ou une <b>vidéo</b>.'); }
  if (d === 'm:posts') { await ans('🗂'); return listPosts(chat, u); }
  if (d === 'm:solde') { await ans('🪙'); return send(chat, soldeTxt(u), kb(shopRows(u))); }
  if (d === 'm:inv') { await ans('🎁'); return command('inviter', '', chat, from, u, true); }
  if (d.startsWith('r:') && PACKS.includes(+d.slice(2))) { await ans('⭐'); return invoice(chat, +d.slice(2)); }
  if (d.startsWith('b:')) {
    const [ok, code] = achat(u, d.slice(2));
    if (!ok) { await ans(code === 'insuf' ? '🪙 Solde insuffisant : rechargez avec des ⭐' : 'Indisponible', true); return code === 'insuf' ? send(chat, '➕ Rechargez vos pièces :', kb(packRows())) : 0; }
    await ans(code === 'deja' ? 'Déjà débloqué' : '✅ Achat effectué'); return send(chat, soldeTxt(u), Object.assign(kb(shopRows(u)), code === 'deja' ? {} : { message_effect_id: FX.fete }));
  }
  if (d.startsWith('a:') && isAdmin(from)) { await ans('✔'); return d === 'a:stats' ? send(chat, statsText()) : d === 'a:users' ? send(chat, usersText()) : d === 'a:canaux' ? canauxList(chat) : fondsList(chat); }
  return ans();
}
async function poll() {
  if (!TOKEN) return console.log('⚠ BOT_TOKEN absent : le site tourne mais le bot est désactivé.');
  const me = await tg('getMe'); if (!me.ok) return console.error('⚠ BOT_TOKEN invalide ou Telegram injoignable :', me.description);
  botId = me.result.id; console.log('Bot connecté : @' + me.result.username); await tg('deleteWebhook', { drop_pending_updates: false });
  const d = (c, t) => ({ command: c, description: t });
  const pub = [d('start', 'Créer ou ouvrir ma page'), d('aide', 'Voir les commandes'), d('voir', 'Voir une page'), d('prix', 'Tarifs'), d('id', 'Identifiant du chat')];
  const priv = pub.concat([d('monprofil', 'Mon lien et mes stats'), d('app', 'Personnaliser mon site'), d('publier', 'Publier photo ou vidéo'), d('mes_posts', 'Vues, clics, suppression'), d('portfolio', 'Mon portfolio'), d('musique', 'Ajouter une musique'), d('fond', 'Fond perso photo/vidéo'), d('solde', 'Pièces et boutique'), d('recharger', 'Acheter des pièces'), d('inviter', 'Inviter un ami'), d('bon', 'Utiliser un bon'), d('modeles', 'Modèles d\'écran'), d('fonctions', 'Fonctions premium'), d('mes_pubs', 'Mes publicités')]);
  if (STORE) { const c = await chk(STORE); console.log('Canal de stockage :', c.replace(/<[^>]+>/g, '')); if (!c.startsWith('✅')) warnAdmins('store', `⚠️ <b>Canal de stockage</b> : ${c}\nSans cela, les comptes seront perdus au redémarrage. Corrigez les droits du bot (${RIGHTS}) puis envoyez /diagnostic.`); }
  await tg('setMyCommands', { commands: pub }); await tg('setMyCommands', { commands: priv, scope: { type: 'all_private_chats' } });
  for (const id of ADMINS) await tg('setMyCommands', { commands: priv.concat([d('admin', 'Panneau admin'), d('diagnostic', 'Vérifier canaux et sauvegarde'), d('stats', 'Statistiques'), d('canaux', 'Canaux obligatoires'), d('fonds', 'Apparences'), d('donner', 'Donner une fonction'), d('pieces', 'Donner des pièces'), d('creer_bon', 'Créer un bon'), d('pubs', 'Publicités'), d('fonction', 'Régler une fonction'), d('modele_prix', 'Prix d\'un modèle'), d('diffuser', 'Message à tous')]), scope: { type: 'chat', chat_id: +id } });
  await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Biozone', web_app: { url: BASE + '/?app=1' } } });
  let off = 0;
  for (;;) {
    const r = await tg('getUpdates', { offset: off, timeout: 25, allowed_updates: ['message', 'callback_query', 'pre_checkout_query', 'channel_post', 'my_chat_member'] });
    if (!r.ok) { console.error('getUpdates :', r.description); await sleep(5000); continue; }
    for (const up of r.result) {
      off = up.update_id + 1;
      try {
        if (up.pre_checkout_query) await tg('answerPreCheckoutQuery', { pre_checkout_query_id: up.pre_checkout_query.id, ok: true });
        else if (up.callback_query) await onCallback(up.callback_query);
        else if (up.message) await onMessage(up.message);
        else if (up.my_chat_member) await onChatMember(up.my_chat_member);
        else if (up.channel_post && /^\/id(@\w+)?\b/.test(up.channel_post.text || '')) { const c = up.channel_post.chat, r = await send(c.id, `🆔 Identifiant de ce canal : <code>${c.id}</code>`); if (!r.ok) await warnAdmins('id' + c.id, `🆔 <b>${esc(c.title || 'canal')}</b> : <code>${c.id}</code>\n⚠️ Je ne peux pas écrire dans ce canal : activez « Publier des messages » pour le bot.`); }
      } catch (e) { console.error('update', e); }
    }
  }
}

/* ---------- comptes web (sans Telegram) ---------- */
const h256 = s => crypto.createHash('sha256').update(s).digest('hex');
const sign = s => crypto.createHmac('sha256', db.secret).update(s).digest('hex').slice(0, 32);
const pwHash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function captcha() { const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8), exp = Date.now() + 6e5, p = `${a + b}.${exp}`; return { q: `${a} + ${b}`, t: p + '.' + sign('cap' + p) }; }
function captchaOk(t, ans) { const [r, exp, sg] = String(t || '').split('.'); return !!sg && sign(`cap${r}.${exp}`) === sg && +exp > Date.now() && String(r) === String(ans).trim(); }
async function sendMail(to, subject, text) {
  if (!MAIL_KEY) return false;
  try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + MAIL_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text }) }); return r.ok; } catch (_) { return false; }
}
const byEmail = e => Object.values(db.users).find(u => u.web && u.web.email === e);
const pending = {}; // inscriptions en attente de code e-mail
function newSession(res, uid) {
  const tok = crypto.randomBytes(32).toString('hex'); db.sessions[h256(tok)] = { uid, exp: Date.now() + 30 * 864e5 };
  const ks = Object.keys(db.sessions); if (ks.length > 3000) for (const k of ks.slice(0, 500)) delete db.sessions[k]; save();
  res.setHeader('set-cookie', `bz=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${SECURE ? '; Secure' : ''}`);
}
function sessionUid(req) { const m = /(?:^|;\s*)bz=([a-f0-9]{64})/.exec(req.headers.cookie || ''); const s = m && db.sessions[h256(m[1])]; return s && s.exp > Date.now() ? s.uid : null; }

/* ---------- API web ---------- */
function auth(req) {
  const init = req.headers['x-init'];
  if (init) {
    const p = new URLSearchParams(init), h = p.get('hash'); p.delete('hash'); const s = [...p.entries()].map(([k, v]) => k + '=' + v).sort().join('\n');
    const key = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest(), good = crypto.createHmac('sha256', key).update(s).digest('hex');
    if (!h || h.length !== good.length || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(good))) return null;
    if (Date.now() / 1000 - (+p.get('auth_date') || 0) > 86400) return null;
    try { return String(JSON.parse(p.get('user')).id); } catch (_) { return null; }
  }
  if (E.DEV && req.headers['x-dev-user']) return String(req.headers['x-dev-user']);
  const uid = sessionUid(req); if (uid && (req.method === 'GET' || req.headers['x-bz'])) return uid; // x-bz : protection CSRF
  return null;
}
const hits = new Map();
function lim(req, key, max, win) { const k = key + (req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''), n = Date.now(), a = (hits.get(k) || []).filter(t => t > n - win); a.push(n); hits.set(k, a); if (hits.size > 5000) hits.clear(); return a.length <= max; }
function view(u, owner) {
  const now = Date.now(), mine = db.posts.filter(p => p.uid === u.id), stats = has(u, 'stats'), P = perks(u);
  const pv = p => { const o = { id: p.id, type: p.type, src: '/media/' + p.fid, cap: p.cap, prix: p.prix, achat: !!p.lien, likes: p.likes, ts: p.ts }; if (owner && stats) { o.views = p.views || 0; o.clicks = p.clicks || 0; } return o; };
  const ad = pickAd(u.id), cert = has(u, 'cert');
  const o = {
    owner, slug: u.slug, bot: BOT, tg: isTg(u.id),
    config: { nom: u.nom, bio: u.bio, photo: u.photo ? '/media/' + u.photo : '', reseaux: u.reseaux, faq: has(u, 'faq') ? u.faq : [], mlinks: u.mlinks, mligne: u.mligne },
    theme: u.theme, music: u.music ? { src: '/media/' + u.music.fid, titre: u.music.titre } : null, fondPerso: u.fondPerso ? { type: u.fondPerso.type, src: '/media/' + u.fondPerso.fid } : null,
    portfolio: has(u, 'portfolio') ? u.portfolio.map(p => ({ id: p.id, titre: p.titre, desc: p.desc, lien: p.lien, type: p.type, src: '/media/' + p.fid })) : [],
    badge: { forme: u.badge.forme, couleur: u.badge.couleur, verified: cert, img: cert && has(u, 'badge_img') && u.badge.img && u.badge.imgId ? '/media/' + u.badge.imgId : '' },
    fonds: db.fonds.map(f => ({ id: 'a' + f.id, nom: f.nom, type: f.type, src: '/media/' + f.fid, prix: f.prix, own: (f.prix === 0 || isAdmin(u.id) || u.owned.fonds.includes(f.id)) && (f.type !== 'video' || has(u, 'fond_video')) })),
    ad: ad ? { id: ad.id, type: ad.type, src: '/media/' + ad.fid, titre: ad.titre } : null,
    posts: mine.filter(p => p.dest === 'home').reverse().map(pv), live: mine.filter(p => p.dest === 'live').reverse().map(pv), stories: mine.filter(p => p.dest === 'story' && p.ts > now - 864e5).reverse().map(pv)
  };
  if (owner) {
    o.perks = P; o.feats = FEATP.map(id => Object.assign({ id, own: P[id] }, fst(id))); o.models = MODELS.map(([id, nom]) => Object.assign({ id, nom, own: modelOk(u, id) }, mst(id)));
    o.wallet = { coins: u.coins }; o.shop = { music: PR.music, fondImg: PR.fondImg, fondVid: PR.fondVid, ppe: PPE, packs: PACKS, ref: REF, rmin: RMIN, rmax: RMAX, pmax: PMAX, modelPrix: MODEL_PRIX }; o.refLink = refLink(u); o.refMsg = refMsg(u);
  }
  return o;
}
const clamp = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
function cleanRes(list) { const out = [], seen = new Set(); for (const r of Array.isArray(list) ? list : []) { const url = r && toUrl(r.type, r.url); if (url && !seen.has(r.type)) { seen.add(r.type); out.push({ type: r.type, url }); } } return out.slice(0, RMAX); }
function applyMe(u, b) {
  const t = u.theme, need = id => has(u, id), str = (v, n) => String(v == null ? '' : v).slice(0, n);
  if ('nom' in b && str(b.nom, 40).trim()) u.nom = str(b.nom, 40).trim(); if ('bio' in b) u.bio = str(b.bio, 220);
  if (Array.isArray(b.reseaux)) { const r = cleanRes(b.reseaux); if (r.length) u.reseaux = r; }
  if (Array.isArray(b.mlinks) && need('modele_liens')) u.mlinks = cleanML(b.mlinks);
  if ('mligne' in b) u.mligne = str(b.mligne, 40);
  const th = b.theme || {};
  if ('fond' in th && fondOk(u, String(th.fond))) t.fond = String(th.fond);
  if ('modele' in th && modelOk(u, +th.modele || 0)) t.modele = +th.modele || 0;
  if ('couleur' in th) { if (!th.couleur) t.couleur = ''; else if (need('couleur_carte') && /^#[0-9a-f]{6}$/i.test(th.couleur)) t.couleur = th.couleur; }
  if ('anim' in th) t.anim = !!th.anim;
  if ('font' in th && FONTS.includes(th.font) && (th.font === 'Inter' || need('police'))) t.font = th.font;
  if ('motif' in th && (!th.motif || need('motif'))) t.motif = str(th.motif, 12);
  if (Array.isArray(th.orbite) && (!th.orbite.length || need('orbite'))) t.orbite = th.orbite.slice(0, 6).map(x => str(x, 12));
  const c = th.cadre;
  if (c && typeof c === 'object') {
    const k = t.cadre; if (['cercle', 'arrondi', 'carre', 'goutte'].includes(c.forme)) k.forme = c.forme;
    if (['aucun', 'solide'].includes(c.style) || (['degrade', 'neon', 'arcenciel'].includes(c.style) && need('cadre_style'))) k.style = c.style;
    if (/^#[0-9a-f]{6}$/i.test(c.couleur || '')) k.couleur = c.couleur; k.ep = clamp(c.ep, 0, 10, k.ep);
    if (need('cadre_cadrage')) { k.taille = clamp(c.taille, 80, 170, k.taille); k.zoom = clamp(c.zoom, 1, 3, k.zoom); k.x = clamp(c.x, 0, 100, k.x); k.y = clamp(c.y, 0, 100, k.y); }
  }
  const bd = b.badge || {};
  if (need('cert')) { if (need('badge_style')) { if (['sceau', 'bouclier', 'etoile'].includes(bd.forme)) u.badge.forme = bd.forme; if (/^#[0-9a-f]{6}$/i.test(bd.couleur || '')) u.badge.couleur = bd.couleur; } if ('img' in bd && (!bd.img || need('badge_img'))) u.badge.img = !!bd.img; }
}
const readRaw = (req, max) => new Promise((ok, ko) => { const a = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { ko(new Error('big')); req.destroy(); } else a.push(c); }); req.on('end', () => ok(Buffer.concat(a))); req.on('error', ko); });
const readBody = async req => { try { return JSON.parse((await readRaw(req, 2e5)).toString() || '{}'); } catch (_) { return {}; } };
const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
const json = (res, code, o) => { res.writeHead(code, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, SEC)); res.end(JSON.stringify(o)); };
const fpath = {}, MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', mp4: 'video/mp4', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const known = fid => db.fonds.some(f => f.fid === fid) || db.ads.some(a => a.fid === fid) || db.posts.some(p => p.fid === fid) || Object.values(db.users).some(u => u.photo === fid || u.badge.imgId === fid || (u.music && u.music.fid === fid) || (u.fondPerso && u.fondPerso.fid === fid) || u.portfolio.some(p => p.fid === fid));
async function media(req, res, fid) {
  if (!TOKEN || !/^[\w-]+$/.test(fid) || !known(fid)) { res.writeHead(404); return res.end(); }
  let fp = fpath[fid]; if (!fp || fp.t < Date.now() - 3e6) { const r = await tg('getFile', { file_id: fid }); if (!r.ok) { res.writeHead(404); return res.end(); } fp = fpath[fid] = { p: r.result.file_path, t: Date.now() }; }
  const url = new URL(`${TG}/file/bot${TOKEN}/${fp.p}`), h = {}; if (req.headers.range) h.range = req.headers.range;
  (url.protocol === 'https:' ? https : http).get(url, { headers: h }, up => {
    const o = Object.assign({ 'cache-control': 'public, max-age=3600', 'accept-ranges': 'bytes' }, SEC);
    for (const k of ['content-length', 'content-range']) if (up.headers[k]) o[k] = up.headers[k];
    o['content-type'] = MIME[(fp.p.split('.').pop() || '').toLowerCase()] || up.headers['content-type'] || 'application/octet-stream'; res.writeHead(up.statusCode, o); up.pipe(res);
  }).on('error', () => { res.writeHead(502); res.end(); });
}
const found = {};
function find(name) {
  if (found[name] && fs.existsSync(found[name])) return found[name];
  for (const r of [__dirname, path.join(__dirname, 'public'), process.cwd(), path.join(process.cwd(), 'public')]) { const f = path.join(r, name); if (fs.existsSync(f)) return (found[name] = f); }
  const walk = (d, n) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return null; } for (const e of l) if (e.isFile() && e.name.toLowerCase() === name.toLowerCase()) return path.join(d, e.name); if (n > 0) for (const e of l) if (e.isDirectory() && !['node_modules', '.git', 'data'].includes(e.name)) { const r = walk(path.join(d, e.name), n - 1); if (r) return r; } return null; };
  const f = walk(__dirname, 3); if (f) found[name] = f; return f;
}
const lsDir = () => { try { return fs.readdirSync(__dirname).join(', '); } catch (_) { return '?'; } };
function page(res, slug) {
  const f = find('index.html'); if (!f) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('index.html introuvable. Envoyez index.html (et logo.jpg) a cote de server.js sur GitHub.\nFichiers presents : ' + lsDir()); }
  let h = fs.readFileSync(f, 'utf8'); const u = slug && bySlug(slug);
  if (u) { const t = esc(u.nom) + ' · Biozone', d = esc(u.bio || 'Ma page Biozone'); h = h.replace(/<title>[^<]*<\/title>/, `<title>${t}</title><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:image" content="${BASE}/logo.jpg">`); }
  res.writeHead(200, Object.assign({ 'content-type': 'text/html; charset=utf-8' }, SEC)); res.end(h);
}
/* envoi d'un fichier du site vers le canal de stockage Telegram, retourne le file_id */
async function toStore(uid, kind, buf, mime) {
  if (!STORE || !TOKEN) return { error: 'stockage' };
  const spec = { photo: ['sendPhoto', 'photo', 'image.jpg'], video: ['sendVideo', 'video', 'video.mp4'], audio: ['sendAudio', 'audio', 'audio.mp3'] }[kind]; if (!spec) return { error: 'kind' };
  const r = await upload(spec[0], Object.assign({ chat_id: STORE, disable_notification: true }, kind === 'video' ? { supports_streaming: true } : {}), spec[1], buf, spec[2], mime);
  if (!r.ok) return { error: r.description || 'telegram' };
  const m = r.result, fid = kind === 'photo' ? m.photo[m.photo.length - 1].file_id : kind === 'video' ? (m.video || m.document).file_id : (m.audio || m.document).file_id;
  db.uploads[fid] = uid; const ks = Object.keys(db.uploads); if (ks.length > 3000) for (const k of ks.slice(0, 500)) delete db.uploads[k]; save();
  return { fid, type: kind === 'audio' ? 'audio' : kind };
}
const mine = (uid, fid) => db.uploads[fid] === uid;
async function api(req, res, p, url) {
  const id = auth(req), U = id && byId(id);
  if (p === '/api/captcha') return json(res, 200, captcha());
  if (p === '/api/signup' && req.method === 'POST') {
    if (!lim(req, 'su', 6, 3600000)) return json(res, 429, { error: 'rate' }); const b = await readBody(req);
    if (b.website) return json(res, 200, { ok: true }); // piège à robots
    if (!captchaOk(b.ct, b.ca)) return json(res, 400, { error: 'captcha' });
    const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    if (!/^[^\s@]{1,64}@[^\s@]{1,200}\.[^\s@]{2,}$/.test(email)) return json(res, 400, { error: 'email' }); if (pw.length < 8 || !/\d/.test(pw) || !/[A-Za-z]/.test(pw)) return json(res, 400, { error: 'password' });
    if (byEmail(email)) return json(res, 400, { error: 'exists' });
    const salt = crypto.randomBytes(16).toString('hex'), rec = { email, salt, hash: pwHash(pw, salt), ref: String(b.ref || '').slice(0, 30) };
    if (MAIL_KEY) { const code = String(crypto.randomInt(100000, 999999)); pending[email] = { rec, code, exp: Date.now() + 6e5, tries: 0 }; const ok = await sendMail(email, 'Votre code Biozone', `Votre code de vérification Biozone : ${code}\nIl expire dans 10 minutes.`); return ok ? json(res, 200, { step: 'verify' }) : json(res, 502, { error: 'mail' }); }
    const nu = newUser('w' + crypto.randomBytes(6).toString('hex'), rec.ref); nu.web = { email, salt, hash: rec.hash }; save(); newSession(res, nu.id); return json(res, 200, { step: 'ok' });
  }
  if (p === '/api/verify' && req.method === 'POST') {
    if (!lim(req, 'vf', 10, 600000)) return json(res, 429, {}); const b = await readBody(req), email = String(b.email || '').trim().toLowerCase(), pd = pending[email];
    if (!pd || pd.exp < Date.now() || ++pd.tries > 5 || String(b.code).trim() !== pd.code) return json(res, 400, { error: 'code' });
    delete pending[email]; const nu = newUser('w' + crypto.randomBytes(6).toString('hex'), pd.rec.ref); nu.web = { email, salt: pd.rec.salt, hash: pd.rec.hash }; save(); newSession(res, nu.id); return json(res, 200, { step: 'ok' });
  }
  if (p === '/api/login' && req.method === 'POST') {
    if (!lim(req, 'lg', 10, 600000)) return json(res, 429, { error: 'rate' }); const b = await readBody(req), w = byEmail(String(b.email || '').trim().toLowerCase());
    const ok = w && crypto.timingSafeEqual(Buffer.from(pwHash(String(b.password || ''), w.web.salt)), Buffer.from(w.web.hash)); if (!ok) return json(res, 401, { error: 'login' }); newSession(res, w.id); return json(res, 200, { ok: true });
  }
  if (p === '/api/logout' && req.method === 'POST') { const m = /(?:^|;\s*)bz=([a-f0-9]{64})/.exec(req.headers.cookie || ''); if (m) { delete db.sessions[h256(m[1])]; save(); } res.setHeader('set-cookie', 'bz=; Path=/; Max-Age=0'); return json(res, 200, { ok: true }); }
  if (p === '/api/me') {
    if (!id) return json(res, 401, { error: 'auth' }); if (!U || !U.slug) return json(res, 404, { error: 'no-profile', rmin: RMIN, rmax: RMAX, nets: Object.fromEntries(Object.entries(NETS).map(([k, v]) => [k, v[0]])) });
    if (req.method === 'POST') { applyMe(U, await readBody(req)); save(); } return json(res, 200, view(U, true));
  }
  if (p === '/api/onboard' && req.method === 'POST') {
    if (!id) return json(res, 401, {}); const b = await readBody(req), r = cleanRes(b.reseaux), nom = String(b.nom || '').trim();
    if (!nom || r.length < RMIN) return json(res, 400, { error: 'incomplet', rmin: RMIN }); let u = U; if (!u) u = newUser(id, String(b.ref || '').slice(0, 30)); if (u.slug) return json(res, 200, { ok: true });
    createProfile(u, nom, r); return json(res, 200, { ok: true, slug: u.slug });
  }
  if (p.startsWith('/api/p/')) { const u = bySlug(decodeURIComponent(p.slice(7))); if (!u || db.banned.includes(u.id)) return json(res, 404, { error: 'not-found' }); return json(res, 200, view(u, id === u.id)); }
  if (p === '/api/buy' && req.method === 'POST') { if (!U) return json(res, 401, {}); const [ok, code] = achat(U, String((await readBody(req)).item || '')); return json(res, 200, { ok, code, coins: U.coins }); }
  if (p === '/api/bon' && req.method === 'POST') {
    if (!U || !lim(req, 'bon', 8, 600000)) return json(res, 429, {}); const c = db.codes[String((await readBody(req)).code || '').trim().toUpperCase()];
    if (!c || c.left <= 0 || c.used.includes(U.id)) return json(res, 200, { ok: false }); c.left--; c.used.push(U.id); U.coins += c.pieces; save(); return json(res, 200, { ok: true, pieces: c.pieces });
  }
  if (p === '/api/invoice' && req.method === 'POST') {
    const b = await readBody(req); if (!id || !isTg(id) || !PACKS.includes(+b.stars)) return json(res, 400, {});
    const r = await tg('createInvoiceLink', { title: `${b.stars * PPE} pièces Biozone`, description: 'Recharge de pièces', payload: `coins:${b.stars}:${id}`, currency: 'XTR', prices: [{ label: 'Pièces', amount: +b.stars }] }); return json(res, r.ok ? 200 : 502, { link: r.result });
  }
  if (p === '/api/upload' && req.method === 'POST') {
    if (!U || !lim(req, 'up', 30, 600000)) return json(res, 401, {}); const kind = url.searchParams.get('kind'), max = kind === 'photo' ? 8e6 : 24e6;
    let buf; try { buf = await readRaw(req, max); } catch (_) { return json(res, 413, { error: 'big' }); } if (!buf.length) return json(res, 400, {});
    const r = await toStore(U.id, kind, buf, String(req.headers['content-type'] || '').split(';')[0]); return json(res, r.error ? 502 : 200, r);
  }
  if (p === '/api/publish' && req.method === 'POST') {
    if (!U || !U.slug) return json(res, 401, {}); const b = await readBody(req);
    if (!mine(U.id, b.fid) || !['photo', 'video'].includes(b.type) || !['home', 'live', 'story'].includes(b.dest)) return json(res, 400, { error: 'fichier' });
    if (b.dest === 'live' && !has(U, 'live')) return json(res, 402, { error: 'premium', f: 'live' }); if (b.vente && !has(U, 'vente')) return json(res, 402, { error: 'premium', f: 'vente' });
    let lien = ''; if (b.vente) { lien = httpsUrl(String(b.lien || '')); if (!lien) return json(res, 400, { error: 'lien' }); }
    db.posts.push({ id: ++db.seq, uid: U.id, type: b.type, fid: b.fid, dest: b.dest, cap: String(b.cap || '').slice(0, 200), prix: b.vente ? String(b.prix || '').slice(0, 20) : '', lien, likes: 0, views: 0, clicks: 0, ts: Date.now() }); save(); return json(res, 200, { ok: true });
  }
  if (p === '/api/photo' && req.method === 'POST') { const b = await readBody(req); if (!U || !mine(U.id, b.fid)) return json(res, 400, {}); U.photo = b.fid; save(); return json(res, 200, { ok: true }); }
  if (p === '/api/music' && req.method === 'POST') { const b = await readBody(req); if (!U || !mine(U.id, b.fid)) return json(res, 400, {}); const [ok, code] = setMusic(U, b.fid, b.titre); return json(res, 200, { ok, code, coins: U.coins }); }
  if (p === '/api/music/del' && req.method === 'POST') { if (!U) return json(res, 401, {}); U.music = null; save(); return json(res, 200, { ok: true }); }
  if (p === '/api/fondperso' && req.method === 'POST') { const b = await readBody(req); if (!U || !mine(U.id, b.fid) || !['photo', 'video'].includes(b.type)) return json(res, 400, {}); const [ok, code] = setFondPerso(U, b.type, b.fid); return json(res, 200, { ok, code, coins: U.coins }); }
  if (p === '/api/portfolio' && req.method === 'POST') {
    const b = await readBody(req); if (!U || !U.slug || !String(b.titre || '').trim()) return json(res, 400, {}); if (!has(U, 'portfolio')) return json(res, 402, { error: 'premium', f: 'portfolio' }); if (U.portfolio.length >= PMAX) return json(res, 400, { error: 'max' }); if (b.fid && !mine(U.id, b.fid)) return json(res, 400, {});
    U.portfolio.push({ id: ++db.pseq, titre: String(b.titre).trim().slice(0, 60), desc: String(b.desc || '').slice(0, 200), lien: httpsUrl(String(b.lien || '')), fid: b.fid || '', type: b.type === 'video' ? 'video' : 'photo' }); save(); return json(res, 200, { ok: true });
  }
  if (/^\/api\/portfolio\/\d+\/delete$/.test(p) && req.method === 'POST') { if (!U) return json(res, 401, {}); const i = U.portfolio.findIndex(x => x.id === +p.split('/')[3]); if (i < 0) return json(res, 404, {}); U.portfolio.splice(i, 1); save(); return json(res, 200, { ok: true }); }
  if (/^\/api\/ad\/\d+\/view$/.test(p) && req.method === 'POST') { const x = db.ads.find(q => q.id === +p.split('/')[3]); if (x && adActive(x) && lim(req, 'ai' + x.id, 1, 60000)) { x.imp++; save(); } return json(res, 200, { ok: true }); }
  if (p.startsWith('/api/like/') && req.method === 'POST') { const x = db.posts.find(q => q.id === +p.slice(10)); if (x && lim(req, 'lk' + x.id, 1, 30000)) { x.likes++; save(); } return json(res, 200, { ok: true }); }
  if (p.startsWith('/api/view/') && req.method === 'POST') { const x = db.posts.find(q => q.id === +p.slice(10)); if (x && lim(req, 'vw' + x.id, 1, 60000)) { x.views = (x.views || 0) + 1; save(); } return json(res, 200, { ok: true }); }
  if (/^\/api\/post\/\d+\/delete$/.test(p) && req.method === 'POST') { const i = db.posts.findIndex(q => q.id === +p.split('/')[3] && q.uid === id); if (!id || i < 0) return json(res, 403, {}); db.posts.splice(i, 1); save(); return json(res, 200, { ok: true }); }
  return json(res, 404, { error: 'api' });
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, BASE), p = url.pathname;
    if (p === '/logo.jpg') { const lf = find('logo.jpg'); if (!lf) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' }); return res.end(fs.readFileSync(lf)); }
    if (p === '/healthz') return json(res, 200, { ok: true });
    if (p.startsWith('/media/')) return await media(req, res, p.slice(7));
    if (p.startsWith('/ad/')) { const x = db.ads.find(q => q.id === +p.slice(4)), l = x && adActive(x) && httpsUrl(x.lien); if (!l) { res.writeHead(404); return res.end(); } if (lim(req, 'ac' + x.id, 5, 60000)) { x.clicks++; save(); } res.writeHead(302, { location: l, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); return res.end(); }
    if (p.startsWith('/go/')) { const x = db.posts.find(q => q.id === +p.slice(4)), l = x && httpsUrl(x.lien); if (!l) { res.writeHead(404); return res.end(); } if (lim(req, 'go' + x.id, 5, 60000)) { x.clicks = (x.clicks || 0) + 1; save(); } res.writeHead(302, { location: l, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); return res.end(); }
    if (p.startsWith('/api/')) return await api(req, res, p, url);
    if (p === '/' || p.startsWith('/u/')) return page(res, p.startsWith('/u/') ? decodeURIComponent(p.slice(3)) : (url.searchParams.get('u') || ''));
    res.writeHead(404, SEC); res.end('Not found');
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end('Erreur'); }
});
(async () => {
  console.log(find('index.html') ? 'Page trouvée : ' + find('index.html') : '⚠ index.html INTROUVABLE. Fichiers présents : ' + lsDir());
  if (!STORE && !E.DATA_DIR) console.log('⚠ Aucune persistance durable : définissez STORAGE_CHAT_ID (canal privé de sauvegarde) ou un disque Render (DATA_DIR).');
  await restore(); migrate();
  server.listen(PORT, '0.0.0.0', () => console.log('Biozone démarré sur le port', PORT, '| adresse publique :', BASE));
  poll().catch(e => console.error('poll', e));
})();
