/* d3d8.dll minimale pour Alice Greenfingers 2 sous Boxedwine (web).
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
enum { TEX = 1, DATA, FREE, DRAW, CLEAR, PRESENT, INIT };

#define M(r) r __stdcall
#define T void *t
static M(HRESULT) z1(T) { return 0; }
static M(HRESULT) z2(T, u32 a) { return 0; }
static M(HRESULT) z3(T, u32 a, u32 b) { return 0; }
static M(HRESULT) z4(T, u32 a, u32 b, u32 c) { return 0; }
static M(HRESULT) z5(T, u32 a, u32 b, u32 c, u32 d) { return 0; }
static M(HRESULT) e2(T, u32 a) { return 0x8876086c; }
static M(HRESULT) e3(T, u32 a, u32 b) { return 0x8876086c; }
static M(HRESULT) e4(T, u32 a, u32 b, u32 c) { return 0x8876086c; }
static M(HRESULT) e5(T, u32 a, u32 b, u32 c, u32 d) { return 0x8876086c; }
static M(HRESULT) e6(T, u32 a, u32 b, u32 c, u32 d, u32 e) { return 0x8876086c; }
static M(HRESULT) e7(T, u32 a, u32 b, u32 c, u32 d, u32 e, u32 f) { return 0x8876086c; }
static M(HRESULT) e8(T, u32 a, u32 b, u32 c, u32 d, u32 e, u32 f, u32 g) { return 0x8876086c; }
static M(HRESULT) e9(T, u32 a, u32 b, u32 c, u32 d, u32 e, u32 f, u32 g, u32 h) { return 0x8876086c; }
#define F(x) ((void *)(x))
typedef struct Obj { void **vt; int ref, genre; u32 id, w, h, fmt, taille; u8 *mem; struct Obj *tex, *surf; } Obj;
enum { GTEX, GSURF, GVB, GIB };
static u32 prochain = 1; static HANDLE tas;
static M(ULONG) o_addref(Obj *o) { return ++o->ref; }
static M(ULONG) o_release(Obj *o) {
    if (o->genre == GSURF && o->tex) return o_release(o->tex);
    if (--o->ref > 0) return o->ref;
    if (o->genre == GTEX) { CMD(FREE, o->id); if (o->surf) HeapFree(tas, 0, o->surf); }
    if (o->mem) VirtualFree(o->mem, 0, MEM_RELEASE);
    HeapFree(tas, 0, o); return 0;
}
static M(HRESULT) o_qi(Obj *o, void *g, void **r) { *r = o; o->ref++; return 0; }
static Obj *neuf(int genre, void **vt) { Obj *o = HeapAlloc(tas, HEAP_ZERO_MEMORY, sizeof(Obj)); o->vt = vt; o->ref = 1; o->genre = genre; return o; }
typedef struct { int pitch; void *bits; } LR;
typedef struct { u32 fmt, type, usage, pool, size, ms, w, h; } Desc;
static M(HRESULT) s_desc(Obj *o, Desc *d) { d->fmt = o->fmt; d->type = 1; d->usage = 0; d->pool = 1; d->size = o->w * o->h * 4; d->ms = 0; d->w = o->w; d->h = o->h; return 0; }
static M(HRESULT) s_lock(Obj *o, LR *l, RECT *r, u32 f) {
    if (!o->mem) o->mem = VirtualAlloc(0, o->w * o->h * 4, MEM_COMMIT, PAGE_READWRITE);
    l->pitch = o->w * 4; l->bits = o->mem + (r ? r->top * l->pitch + r->left * 4 : 0); return 0;
}
static void envoie(Obj *tex, Obj *src, int sx, int sy, int w, int h, int dx, int dy) {
    int y = 0;
    while (y < h) {
        int n = h - y, k; if (n * w > 65536) n = 65536 / w; if (n < 1) n = 1;
        place(28 + n * w * 4);
        { u32 v[] = { DATA, tex->id, dx, dy + y, w, n, n * w * 4 }; mots(7, v); }
        for (k = 0; k < n; k++) octets(src->mem + ((sy + y + k) * src->w + sx) * 4, w * 4);
        y += n;
    }
}
static M(HRESULT) s_unlock(Obj *o) { if (o->tex && o->mem) envoie(o->tex, o, 0, 0, o->w, o->h, 0, 0); return 0; }
static void *vsurf[] = { F(o_qi), F(o_addref), F(o_release), F(e2), F(e5), F(e4), F(z2), F(e3), F(s_desc), F(s_lock), F(s_unlock) };
static M(HRESULT) t_desc(Obj *o, u32 l, Desc *d) { return s_desc(o->surf, d); }
static M(HRESULT) t_surf(Obj *o, u32 l, Obj **s) { *s = o->surf; o->ref++; return 0; }
static M(HRESULT) t_lock(Obj *o, u32 l, LR *r, RECT *c, u32 f) { return s_lock(o->surf, r, c, f); }
static M(HRESULT) t_unlock(Obj *o, u32 l) { return s_unlock(o->surf); }
static M(u32) t_un(T) { return 1; }
static M(u32) t_type(T) { return 3; }
static void *vtex[] = { F(o_qi), F(o_addref), F(o_release), F(e2), F(e5), F(e4), F(z2), F(z2), F(z1), F(z1), F(t_type), F(z2), F(z1), F(t_un), F(t_desc), F(t_surf), F(t_lock), F(t_unlock), F(z2) };
static M(HRESULT) b_lock(Obj *o, u32 off, u32 n, u8 **p, u32 f) { *p = o->mem + off; return 0; }
static M(HRESULT) b_desc(Obj *o, u32 *d) { d[0] = o->fmt; d[1] = 6; d[2] = 0; d[3] = 0; d[4] = o->taille; d[5] = 0; return 0; }
static void *vbuf[] = { F(o_qi), F(o_addref), F(o_release), F(e2), F(e5), F(e4), F(z2), F(z2), F(z1), F(z1), F(z1), F(b_lock), F(z1), F(b_desc) };

/* ---------- peripherique ---------- */
static u32 rs[256], ts[8][32]; static Obj *tex0, *vb, *ib; static u32 pas, fvf, base; static u32 L = 640, H = 480; static HWND fen; static void *dev[1], *d3d[1];
static M(HRESULT) d_qi(T, void *g, void **r) { *r = t; return 0; }
static M(ULONG) d_ref(T) { return 2; }
static M(ULONG) d_rel(T) { return 1; }
static M(HRESULT) d_mem(T) { return 128 << 20; }
static M(HRESULT) d_getd3d(T, void **p) { *p = d3d; return 0; }
static M(HRESULT) caps(u32 *c) {
    zero(c, 212); c[0] = 1; c[3] = 0x20020000; c[6] = 0x001bbe94 | 0x10; c[7] = 0x00010000; c[8] = 0x000e53b2; c[9] = 0x07332191; c[10] = 0xff; c[11] = 0x1fff; c[12] = 0x1fff; c[13] = 0xff; c[14] = 0x000b5209; c[15] = 0x00004cc5 & ~2; c[16] = 0x07030700; c[19] = 0x1f; c[20] = 0x1f; c[21] = 0x1f;
    c[22] = 4096; c[23] = 4096; c[24] = 256; c[25] = 128; c[26] = 4096; c[27] = 1; return 0;
}
static M(HRESULT) d_caps(T, u32 *c) { return caps(c); }
static M(HRESULT) d_mode(T, u32 *m) { m[0] = L; m[1] = H; m[2] = 60; m[3] = 22; return 0; }
static void coller(void) {      /* sans cadre, en haut a gauche : un point de l'ecran = un point du jeu */
    RECT r; POINT o; o.x = o.y = 0; ClientToScreen(fen, &o); GetClientRect(fen, &r);
    if (o.x || o.y || r.right != (int)L || r.bottom != (int)H) { SetWindowLongA(fen, GWL_STYLE, WS_POPUP | WS_VISIBLE); SetWindowPos(fen, HWND_TOP, 0, 0, L, H, SWP_SHOWWINDOW | SWP_FRAMECHANGED); }
}
static M(HRESULT) d_present(T, void *a, void *b, void *c, void *d) {
    static u32 image; int i = 0; CMD(PRESENT, ++image); P[0].w = W; if (image % 64 == 5) coller();
    while (libre() < N - 400000 && i < 60) Sleep(i++ < 2 ? 0 : 1);      /* laisse la page dessiner */
    return 0;
}
static M(HRESULT) d_reset(T, u32 *p) { if (p[0]) L = p[0]; if (p[1]) H = p[1]; CMD(INIT, L, H); return 0; }
static M(HRESULT) d_ctex(T, u32 w, u32 h, u32 n, u32 u, u32 f, u32 pool, Obj **r) {
    Obj *o = neuf(GTEX, vtex), *s = neuf(GSURF, vsurf); o->id = prochain++; o->w = s->w = w; o->h = s->h = h; o->fmt = s->fmt = f; o->surf = s; s->tex = o; CMD(TEX, o->id, w, h, f); *r = o; return 0;
}
static M(HRESULT) d_cimg(T, u32 w, u32 h, u32 f, Obj **r) { Obj *s = neuf(GSURF, vsurf); s->w = w; s->h = h; s->fmt = f; s->mem = VirtualAlloc(0, w * h * 4, MEM_COMMIT, PAGE_READWRITE); *r = s; return 0; }
static M(HRESULT) d_cvb(T, u32 n, u32 u, u32 f, u32 pool, Obj **r) { Obj *o = neuf(GVB, vbuf); o->taille = n; o->fmt = f; o->mem = VirtualAlloc(0, n, MEM_COMMIT, PAGE_READWRITE); *r = o; return 0; }
static M(HRESULT) d_copy(T, Obj *s, RECT *r, u32 n, Obj *d, POINT *p) {
    RECT tout; u32 i; tout.left = tout.top = 0; tout.right = s->w; tout.bottom = s->h; if (!r) { r = &tout; n = 1; }
    for (i = 0; i < n; i++) {
        int x = p ? p[i].x : r[i].left, y = p ? p[i].y : r[i].top, w = r[i].right - r[i].left, h = r[i].bottom - r[i].top;
        if (d->tex && s->mem) envoie(d->tex, s, r[i].left, r[i].top, w, h, x, y);
        else if (d->mem && s->mem) { int k; for (k = 0; k < h; k++) copie(d->mem + ((y + k) * d->w + x) * 4, s->mem + ((r[i].top + k) * s->w + r[i].left) * 4, w * 4); }
    }
    return 0;
}
static M(HRESULT) d_front(T, Obj *s) { if (s->mem) zero(s->mem, s->w * s->h * 4); return 0; }
static M(HRESULT) d_back(T, u32 i, u32 k, Obj **r) { return d_cimg(t, L, H, 21, r); }
static M(HRESULT) d_clear(T, u32 n, void *r, u32 f, u32 c, float z, u32 st) { if (f & 1) CMD(CLEAR, c); return 0; }
static M(HRESULT) d_srs(T, u32 k, u32 v) { if (k < 256) rs[k] = v; return 0; }
static M(HRESULT) d_grs(T, u32 k, u32 *v) { *v = k < 256 ? rs[k] : 0; return 0; }
static M(HRESULT) d_stss(T, u32 s, u32 k, u32 v) { if (s < 8 && k < 32) ts[s][k] = v; return 0; }
static M(HRESULT) d_gtss(T, u32 s, u32 k, u32 *v) { *v = s < 8 && k < 32 ? ts[s][k] : 0; return 0; }
static M(HRESULT) d_stex(T, u32 s, Obj *o) { if (!s) tex0 = o; return 0; }
static M(HRESULT) d_svs(T, u32 h) { fvf = h; return 0; }
static M(HRESULT) d_svb(T, u32 s, Obj *o, u32 p) { if (!s) { vb = o; pas = p; } return 0; }
static M(HRESULT) d_sib(T, Obj *o, u32 b) { ib = o; base = b; return 0; }
static u32 sommets(u32 t, u32 n) { return t == 1 ? n : t == 2 ? n * 2 : t == 3 ? n + 1 : t == 4 ? n * 3 : n + 2; }
static void entete(u32 type, u32 n, u32 p, u32 octs) {
    u32 v[] = { DRAW, type, n, p, fvf, tex0 ? tex0->id : 0, rs[27], rs[19], rs[20], rs[15] | rs[24] << 8, ts[0][1], ts[0][4], ts[0][16], ts[0][13], octs };
    place(sizeof v + octs); mots(sizeof v / 4, v);
}
static M(HRESULT) d_draw(T, u32 type, u32 deb, u32 n) { u32 k = sommets(type, n); if (!vb || !n) return 0; entete(type, k, pas, k * pas); octets(vb->mem + deb * pas, k * pas); return 0; }
static M(HRESULT) d_drawup(T, u32 type, u32 n, void *p, u32 s) { u32 k = sommets(type, n); entete(type, k, s, k * s); octets(p, k * s); return 0; }
static M(HRESULT) d_drawi(T, u32 type, u32 mi, u32 nv, u32 deb, u32 n) {
    u32 k = sommets(type, n), i; unsigned short *x; if (!vb || !ib || !n) return 0; x = (unsigned short *)ib->mem + deb;
    entete(type, k, pas, k * pas); for (i = 0; i < k; i++) octets(vb->mem + (x[i] + base) * pas, pas); return 0;
}
static M(HRESULT) d_vp(T, u32 *v) { v[0] = v[1] = 0; v[2] = L; v[3] = H; v[4] = 0; v[5] = 0x3f800000; return 0; }
static void *vdev[97] = {
 F(d_qi),F(d_ref),F(d_rel),F(z1),F(d_mem),F(z2),F(d_getd3d),F(d_caps),F(d_mode),F(e2),
 F(z4),F(z4),F(z2),F(e3),F(d_reset),F(d_present),F(d_back),F(e2),F(z3),F(e2),
 F(d_ctex),F(e9),F(e7),F(d_cvb),F(d_cvb),F(e7),F(e6),F(d_cimg),F(d_copy),F(e3),
 F(d_front),F(z3),F(e2),F(e2),F(z1),F(z1),F(d_clear),F(z3),F(e3),F(z3),
 F(z2),F(d_vp),F(z2),F(e2),F(z3),F(e3),F(z3),F(e3),F(z3),F(e3),
 F(d_srs),F(d_grs),F(z1),F(e2),F(z2),F(z2),F(z2),F(e3),F(z2),F(e2),
 F(e3),F(d_stex),F(d_gtss),F(d_stss),F(z2),F(e4),F(z3),F(e3),F(z2),F(e2),
 F(d_draw),F(d_drawi),F(d_drawup),F(e9),F(e6),F(e5),F(d_svs),F(e2),F(z2),F(z4),
 F(e4),F(e4),F(e4),F(d_svb),F(e4),F(d_sib),F(e3),F(e3),F(z2),F(e2),
 F(z2),F(z4),F(e4),F(e4),F(z4),F(z4),F(z2) };
static M(HRESULT) i_id(T, u32 a, u32 f, u8 *d) { zero(d, 1068); lstrcpyA((char *)d, "alice"); lstrcpyA((char *)d + 512, "Alice WebGL"); return 0; }
static M(u32) i_nb(T, u32 a) { return 1; }
static M(HRESULT) i_enum(T, u32 a, u32 i, u32 *m) { if (i) return 0x8876086a; return d_mode(t, m); }
static M(HRESULT) i_dmode(T, u32 a, u32 *m) { return d_mode(t, m); }
static M(HRESULT) i_caps(T, u32 a, u32 b, u32 *c) { return caps(c); }
static M(HRESULT) i_create(T, u32 a, u32 ty, HWND h, u32 f, u32 *p, void **r) {
    init(); if (p[0]) L = p[0]; if (p[1]) H = p[1]; fen = p[6] ? (HWND)p[6] : h;
    coller();
    rs[27] = 0; rs[19] = 2; rs[20] = 1; ts[0][1] = 4; ts[0][4] = 2; ts[0][13] = ts[0][14] = 1;
    CMD(INIT, L, H); dev[0] = vdev; *r = dev; return 0;
}
static M(u32) i_ref(T) { return 1; }
static M(HRESULT) i_dt(T, u32 a, u32 b, u32 c, u32 d, u32 e) { return 0; }
static M(HRESULT) i_df(T, u32 a, u32 b, u32 c, u32 d, u32 e, u32 f) { return 0; }
static void *vd3d[] = { F(d_qi), F(i_ref), F(i_ref), F(z2), F(i_ref), F(i_id), F(i_nb), F(i_enum), F(i_dmode), F(i_dt), F(i_df), F(i_dt), F(i_dt), F(i_caps), F(z2), F(i_create) };
static void son(void) {      /* le melangeur MMX de FMOD sort du silence dans le moteur web : on prend celui qui calcule en virgule flottante */
    HMODULE h = GetModuleHandleA("fmod.dll"); int (__stdcall *m)(int) = h ? (void *)GetProcAddress(h, "_FSOUND_SetMixer@4") : 0; if (m) m(5);
}
__declspec(dllexport) void *__stdcall Direct3DCreate8(u32 v) {son(); 
    tas = GetProcessHeap(); L = GetSystemMetrics(0); H = GetSystemMetrics(1); d3d[0] = vd3d; return d3d;
}
BOOL WINAPI DllMainCRTStartup(HINSTANCE h, DWORD r, LPVOID p) { return TRUE; }
