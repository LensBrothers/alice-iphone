/* ddraw.dll minimale pour Alice Greenfingers (1) sous Boxedwine (web).
   Rien n'est dessine ici : les commandes passent par un anneau de pages memoire
   que la page web retrouve grace a leur en-tete, puis dessine avec WebGL. */
#include <windows.h>
typedef unsigned int u32; typedef unsigned char u8;
#define PAGES 768
#define UTILE 4064
#define N (PAGES * UTILE)
typedef struct { u32 m[4], idx, r, w, pad; u8 d[UTILE]; } Page;
static Page *P; static u32 W; static int pret;
#define R (*(volatile u32 *)&P[0].r)
static void copie(void *d, const void *s, u32 n) { u32 k = n >> 2; n &= 3; __asm__ volatile("cld; rep movsl; mov %3,%%ecx; rep movsb" : "+D"(d), "+S"(s), "+c"(k) : "r"(n) : "memory"); }
static void zero(void *d, u32 n) { n >>= 2; __asm__ volatile("cld; rep stosl" : "+D"(d), "+c"(n) : "a"(0) : "memory"); }
void *memset(void *d, int c, size_t n) { u8 *p = d; while (n--) *p++ = c; return d; }
void *memcpy(void *d, const void *s, size_t n) { copie(d, s, n); return d; }
static void init(void) {
    static const u32 k = 0x5a17c3e9; u32 i;
    if (pret) return; pret = 1;
    P = VirtualAlloc(0, PAGES * 4096, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    for (i = 0; i < PAGES; i++) {
        volatile u32 a = 0x43494c41 ^ k, b = 0x3344335f ^ k, c = 0x4e415f38 ^ k, d = 0x7e21554e ^ k;
        P[i].m[0] = a ^ k; P[i].m[1] = b ^ k; P[i].m[2] = c ^ k; P[i].m[3] = d ^ k; P[i].idx = i;
    }
}
static u32 libre(void) { u32 r = R; return r > W ? r - W - 1 : N - (W - r) - 1; }
static void place(u32 n) { int i = 0; while (libre() < n) { P[0].w = W; Sleep(i++ < 3 ? 0 : 1); } }
static void octets(const void *s, u32 n) {
    const u8 *q = s;
    while (n) { u32 pg = W / UTILE, o = W % UTILE, k = UTILE - o; if (k > n) k = n; copie(P[pg].d + o, q, k); q += k; n -= k; W += k; if (W == N) W = 0; }
}
static void mots(int n, const u32 *v) { octets(v, n * 4); }
#define CMD(...) do { u32 v_[] = { __VA_ARGS__ }; place(sizeof v_); mots(sizeof v_ / 4, v_); } while (0)
enum { TEX = 1, DATA, FREE, DRAW, CLEAR, PRESENT, INIT, QUADS, FILL, DATA16 };
#define M(r) r __stdcall
#define T void *t
#define F(x) ((void *)(x))
typedef unsigned short u16;
static M(HRESULT) z1(T) { return 0; }
static M(HRESULT) z2(T, u32 a) { return 0; }
static M(HRESULT) z3(T, u32 a, u32 b) { return 0; }
static M(HRESULT) z4(T, u32 a, u32 b, u32 c) { return 0; }
static M(HRESULT) z5(T, u32 a, u32 b, u32 c, u32 d) { return 0; }
static M(HRESULT) z6(T, u32 a, u32 b, u32 c, u32 d, u32 e) { return 0; }
static M(HRESULT) e2(T, u32 a) { return 0x80004001; }
static M(HRESULT) e3(T, u32 a, u32 b) { return 0x80004001; }
static M(HRESULT) e4(T, u32 a, u32 b, u32 c) { return 0x80004001; }
static M(HRESULT) e5(T, u32 a, u32 b, u32 c, u32 d) { return 0x80004001; }
static M(HRESULT) e6(T, u32 a, u32 b, u32 c, u32 d, u32 e) { return 0x80004001; }

enum { PRIM = 1, FOND, IMAGE };
typedef struct { void **vt; int ref, genre; u32 id, w, h, cle, aCle, sale; u16 *mem; } Surf;
static u32 L = 640, H = 480, prochain = 2; static HANDLE tas; static HWND fen; static Surf *fond;
#define RIEN 0x00010203u              /* marque les pixels que le jeu n'a pas touches */

/* ---------- lots de rectangles : une seule commande pour plusieurs copies de la meme image ---------- */
#define LOT 400
#define BOUTON (*(volatile u32 *)0xa49f80)      /* mis a 1 par le jeu retouche pendant qu'il dessine ses boutons */
static struct { short x, y, sx, sy, w, h; } lot[LOT]; static u32 nlot, lotId, lotMel;
int ecran __asm__("_ecran"); u32 retour __asm__("_retour");      /* ecran : dessin fixe (boutons, texte, fenetres), par opposition au jardin qui defile */
#define FIXE(n, t) __attribute__((naked)) static void n(void) { __asm__("popl _retour\n movl $1, _ecran\n movl $" #t ", %eax\n call *%eax\n movl $0, _ecran\n jmp *_retour"); }
FIXE(fixe1, 0x426dc0) FIXE(fixe0, 0x426c90)
/* boutons poses a cote d'Alice (deposer l'outil, annuler) : ils appartiennent au jardin, pas a une fenetre. Leur place est notee pour la page. */
int monde __asm__("_monde"); u32 retour2 __asm__("_retour2");
#define NOTE 0xa49fcc                /* x, y des deux derniers boutons */
__attribute__((naked)) static void aCote(void) { __asm__("popl _retour2\n movl 0xa49fd4, %eax\n movl %eax, 0xa49fcc\n movl 0xa49fd8, %eax\n movl %eax, 0xa49fd0\n movl (%esp), %eax\n movl %eax, 0xa49fd4\n movl 4(%esp), %eax\n movl %eax, 0xa49fd8\n movl $1, _monde\n movl $0x42e0d0, %eax\n call *%eax\n movl $0, _monde\n jmp *_retour2"); }
static void marquer(void) {      /* les appels de dessin fixes du jeu passent par ces relais */
    static const u32 A[] = { 0x42c261, 0x42c2e2, 0x42c320, 0x42c35c, 0x42c38d, 0x42c3e1, 0x42c424, 0x42c466, 0x42c48f, 0x42c67d, 0x42e109, 0x42e1a3 }, B[] = { 0x411a8c, 0x411bee, 0x4125c1, 0x412aa3, 0x41363e, 0x41369d };
    DWORD d; u32 i; VirtualProtect((void *)0x401000, 0x38000, PAGE_EXECUTE_READWRITE, &d);
    for (i = 0; i < 12; i++) if (*(u8 *)A[i] == 0xe8 && A[i] + 5 + *(int *)(A[i] + 1) == 0x426dc0) *(int *)(A[i] + 1) = (int)fixe1 - (int)A[i] - 5;
    { static const u32 C[3] = { 0x40a469, 0x40a4ee, 0x40a70d }; for (i = 0; i < 3; i++) if (*(u8 *)C[i] == 0xe8 && C[i] + 5 + *(int *)(C[i] + 1) == 0x42e0d0) *(int *)(C[i] + 1) = (int)aCote - (int)C[i] - 5; }
    for (i = 0; i < 6; i++) if (*(u8 *)B[i] == 0xe8 && B[i] + 5 + *(int *)(B[i] + 1) == 0x426c90) *(int *)(B[i] + 1) = (int)fixe0 - (int)B[i] - 5;
}
static void vide(void) { if (nlot) { u32 v[] = { QUADS, lotId, lotMel, nlot }; place(16 + nlot * 12); mots(4, v); octets(lot, nlot * 12); nlot = 0; } }
static void rect(u32 id, u32 mel, int x, int y, int sx, int sy, int w, int h) {
    if (nlot == LOT || id != lotId || mel != lotMel) vide();
    lotId = id; lotMel = mel; lot[nlot].x = x; lot[nlot].y = y; lot[nlot].sx = sx; lot[nlot].sy = sy; lot[nlot].w = w; lot[nlot].h = h | (BOUTON ? 0x4000 : 0) | (ecran && !monde ? 0x2000 : 0); nlot++;
}
static u32 ligne[2048];
#define RIEN16 0x0861
/* pixels 16 bits tels quels ; la page met la couleur transparente a alpha 0 */
static void envoie16(u32 id, const u16 *m, int pas_, int x, int y, int w, int h, u32 cle) {
    while (h > 0) {
        int n = 131072 / w, o; if (n > h) n = h; o = (n * w * 2 + 3) & ~3;
        place(36 + o); { u32 v[] = { DATA16, id, x, y, w, n, cle, o }; mots(8, v); }
        { int j; for (j = 0; j < n; j++) octets(m + j * pas_, w * 2); if (o > n * w * 2) octets("\0\0\0", o - n * w * 2); }
        m += n * pas_; y += n; h -= n;
    }
}
static void envoie(Surf *s) { s->sale = 0; vide(); envoie16(s->id, s->mem, s->w, 0, 0, s->w, s->h, s->aCle ? s->cle & 0xffff : 0xffffffff); }
/* ce que le jeu a dessine lui-meme (ombres, texte) : on n'envoie que les pixels touches */
static void envoieTouche(const u32 *mem, int x, int y, int w, int h) {
    int j, k; if (w <= 0 || h <= 0) return; vide();
    while (h > 0) {
        int n = 65536 / w; if (n > h) n = h;
        place(28 + n * w * 4); { u32 v[] = { DATA, 1, x, y, w, n, n * w * 4 }; mots(7, v); }
        for (j = 0; j < n; j++) { const u32 *q = mem + (y + j) * L + x; for (k = 0; k < w; k++) ligne[k] = q[k] == RIEN ? 0 : q[k] | 0xff000000; octets(ligne, w * 4); }
        rect(1, 1, x, y, x, y, w, n); vide(); y += n; h -= n;
    }
}
static void remplir(u32 *p, u32 v, u32 n) { __asm__ volatile("cld; rep stosl" : "+D"(p), "+c"(n) : "a"(v) : "memory"); }

/* ---------- surfaces ---------- */
static M(HRESULT) s_qi(Surf *o, void *g, void **r) { *r = o; o->ref++; return 0; }
static M(ULONG) s_addref(Surf *o) { return ++o->ref; }
static M(ULONG) s_release(Surf *o) {
    if (--o->ref > 0) return o->ref; if (o->genre == IMAGE) { vide(); CMD(FREE, o->id); }
    if (o->mem) VirtualFree(o->mem, 0, MEM_RELEASE); if (o == fond) fond = 0; HeapFree(tas, 0, o); return 0;
}
static void format(u32 *f) { f[0] = 32; f[1] = 0x40; f[2] = 0; f[3] = 16; f[4] = 0xf800; f[5] = 0x7e0; f[6] = 0x1f; f[7] = 0; }
static M(HRESULT) s_format(Surf *o, u32 *f) { format(f); return 0; }
static M(HRESULT) s_desc(Surf *o, u32 *d) { d[1] = 0x100f; d[2] = o->h; d[3] = o->w; d[4] = o->w * 2; d[9] = (u32)o->mem; format(d + 18); d[26] = o->genre == PRIM ? 0x200 : 0x840; return 0; }
static RECT pris;
static M(HRESULT) s_lock(Surf *o, RECT *r, u32 *d, u32 f, u32 e) {
    s_desc(o, d);
    if (o->genre == IMAGE) { o->sale = 1; d[9] = (u32)(o->mem + (r ? r->top * o->w + r->left : 0)); return 0; }
    if (r) pris = *r; else { pris.left = pris.top = 0; pris.right = L; pris.bottom = H; }
    if (pris.left < 0) pris.left = 0; if (pris.top < 0) pris.top = 0; if (pris.right > (int)L) pris.right = L; if (pris.bottom > (int)H) pris.bottom = H;
    { int y; for (y = pris.top; y < pris.bottom; y++) { u16 *q = o->mem + y * L + pris.left; int k = pris.right - pris.left; if (k > 0 && ((u32)q & 2)) *q++ = RIEN16, k--; if (k > 1) remplir((u32 *)q, RIEN16 * 0x10001u, k >> 1); if (k & 1 && k > 0) q[k - 1] = RIEN16; } }
    d[9] = (u32)(o->mem + (r ? r->top * (int)L + r->left : 0)); return 0;
}
static M(HRESULT) s_unlock(Surf *o, void *p) { if (o->genre != IMAGE) { int w = pris.right - pris.left, h = pris.bottom - pris.top; if (w > 0 && h > 0) { vide(); envoie16(1, o->mem + pris.top * L + pris.left, L, pris.left, pris.top, w, h, RIEN16); rect(1, 1, pris.left, pris.top, pris.left, pris.top, w, h); vide(); } } return 0; }
static M(HRESULT) s_cle(Surf *o, u32 f, u32 *k) { if (k && (!o->aCle || o->cle != k[0])) { o->cle = k[0]; o->aCle = 1; o->sale = 1; } return 0; }
static void coller(void) {
    RECT r; POINT o; o.x = o.y = 0; if (!fen) return; ClientToScreen(fen, &o); GetClientRect(fen, &r);
    if (o.x || o.y || r.right != (int)L || r.bottom != (int)H) { SetWindowLongA(fen, GWL_STYLE, WS_POPUP | WS_VISIBLE); SetWindowPos(fen, HWND_TOP, 0, 0, L, H, SWP_SHOWWINDOW | SWP_FRAMECHANGED); }
}
static HRESULT montrer(void) {
    static u32 image; vide(); CMD(PRESENT, ++image, *(u32 *)0xa1771c, *(u32 *)0xa17720); P[0].w = W; if (image % 64 == 5) coller();
    { static u32 vu; int i = 0; while (P[2].w == vu && i++ < 25) Sleep(1); vu = P[2].w; }        /* une image du jeu par image de l'ecran : ni trop vite, ni temps mort */
    return 0;
}
static u32 clair(u32 c) { u32 r = c >> 11 & 31, v = c >> 5 & 63, b = c & 31; return (r << 3 | r >> 2) << 16 | (v << 2 | v >> 4) << 8 | b << 3 | b >> 2; }
static M(HRESULT) s_flip(Surf *o, void *c, u32 f) { return montrer(); }
static M(HRESULT) s_blt(Surf *o, RECT *r, Surf *s, RECT *q, u32 f, u32 *fx) {
    if (o->genre == PRIM) return montrer();
    if (f & 0x400) { int x = r ? r->left : 0, y = r ? r->top : 0; vide(); CMD(FILL, clair(fx[20]), x, y, r ? r->right - x : L, r ? r->bottom - y : H); return 0; }
    if (s && s->genre == IMAGE) { if (s->sale) envoie(s); rect(s->id, s->aCle && (f & 0x8000) ? 1 : 0, r ? r->left : 0, r ? r->top : 0, q ? q->left : 0, q ? q->top : 0, q ? q->right - q->left : s->w, q ? q->bottom - q->top : s->h); }
    return 0;
}
static M(HRESULT) s_fast(Surf *o, u32 x, u32 y, Surf *s, RECT *q, u32 f) {
    if (o->genre != FOND || !s || s->genre != IMAGE) return 0; if (s->sale) envoie(s);
    rect(s->id, s->aCle && (f & 1) ? 1 : 0, x, y, q ? q->left : 0, q ? q->top : 0, q ? q->right - q->left : s->w, q ? q->bottom - q->top : s->h); return 0;
}
/* texte Windows : dessine dans une image a part */
static HDC dc; static HBITMAP bmp; static u32 *dib;
static M(HRESULT) s_getdc(Surf *o, HDC *r) {
    if (!dc) { BITMAPINFO b; zero(&b, sizeof b & ~3); b.bmiHeader.biSize = 40; b.bmiHeader.biWidth = L; b.bmiHeader.biHeight = -(int)H; b.bmiHeader.biPlanes = 1; b.bmiHeader.biBitCount = 32; dc = CreateCompatibleDC(0); bmp = CreateDIBSection(dc, &b, 0, (void **)&dib, 0, 0); SelectObject(dc, bmp); }
    remplir(dib, RIEN, L * H); *r = dc; return 0;
}
static M(HRESULT) s_reldc(Surf *o, HDC h) {
    int x, y, a = L, b = -1, c = H, d = -1; GdiFlush();
    for (y = 0; y < (int)H; y++) { u32 *q = dib + y * L; for (x = 0; x < (int)L; x++) if (q[x] != RIEN) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; d = y; } }
    ecran = 1; if (b >= a) envoieTouche(dib, a, c, b - a + 1, d - c + 1); ecran = 0; return 0;
}
static Surf *neuve(int genre, u32 w, u32 h);
static M(HRESULT) s_attache(Surf *o, void *c, Surf **r) { *r = fond ? fond : (fond = neuve(FOND, L, H)); return 0; }
static void *vsurf[] = { F(s_qi), F(s_addref), F(s_release), F(z2), F(z2), F(s_blt), F(z4), F(s_fast), F(z3), F(z3), F(z4), F(s_flip), F(s_attache), F(z2), F(z2), F(e2), F(e3), F(s_getdc), F(z2), F(e3), F(e2), F(s_format), F(s_desc), F(z3), F(z1), F(s_lock), F(s_reldc), F(z1), F(z2), F(s_cle), F(z3), F(z2), F(s_unlock), F(z4), F(z3), F(z3) };
static Surf *neuve(int genre, u32 w, u32 h) {
    Surf *o = HeapAlloc(tas, HEAP_ZERO_MEMORY, sizeof *o); o->vt = vsurf; o->ref = 1; o->genre = genre; o->w = w; o->h = h;
    if (genre != PRIM) o->mem = VirtualAlloc(0, w * h * 2, MEM_COMMIT, PAGE_READWRITE);
    if (genre == IMAGE) { o->id = prochain++; o->sale = 1; CMD(TEX, o->id, w, h, 21); } return o;
}

/* ---------- DirectDraw ---------- */
static void *vclip[] = { F(z3), F(z1), F(z1), F(e4), F(e2), F(z3), F(e2), F(z3), F(z3) };
static void *clip[1], *dd[1];
static M(HRESULT) d_clip(T, u32 f, void **r, void *u) { clip[0] = vclip; *r = clip; return 0; }
static M(HRESULT) d_surf(T, u32 *d, Surf **r, void *u) {
    u32 c = d[26]; if (c & 0x200) { *r = neuve(PRIM, L, H); return 0; }
    if (!fond && (d[1] & 6) == 6 && d[3] == L && d[2] == H && !(d[1] & 8)) { *r = fond = neuve(FOND, L, H); return 0; }
    *r = neuve(IMAGE, d[3], d[2]); return 0;
}
static M(HRESULT) d_coop(T, HWND h, u32 f) { fen = h; return 0; }
static M(HRESULT) d_mode(T, u32 w, u32 h, u32 b) {
    if (b != 16) return 0x80004001; L = w; H = h; CMD(INIT, L, H); CMD(TEX, 1, L, H, 21); P[0].w = W; coller(); return 0;
}
static void *vdd[] = { F(z3), F(z1), F(z1), F(z1), F(d_clip), F(e5), F(d_surf), F(e3), F(e5), F(e5), F(z1), F(z3), F(e2), F(e3), F(e3), F(e2), F(e2), F(e2), F(z2), F(z1), F(d_coop), F(d_mode), F(z3) };
static void son(void) {      /* le melangeur MMX de FMOD sort du silence dans le moteur web : on prend celui qui calcule en virgule flottante */
    HMODULE h = GetModuleHandleA("fmod.dll"); int (__stdcall *m)(int) = h ? (void *)GetProcAddress(h, "_FSOUND_SetMixer@4") : 0; if (m) m(5);
}
__declspec(dllexport) HRESULT __stdcall DirectDrawCreate(void *g, void **r, void *u) { son(); marquer(); tas = GetProcessHeap(); init(); dd[0] = vdd; *r = dd; return 0; }
BOOL WINAPI DllMainCRTStartup(HINSTANCE h, DWORD r, LPVOID p) { return TRUE; }
