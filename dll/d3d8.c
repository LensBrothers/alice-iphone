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

volatile u32 BO[24] __asm__("_BO");
#define LARGE 1024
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
static void chaqueImage(void);
static M(HRESULT) d_present(T, void *a, void *b, void *c, void *d) {
    static u32 image; CMD(PRESENT, ++image, BO[9], BO[10]); P[0].w = W; chaqueImage(); if (image % 64 == 5) coller();
    { static u32 vu; int i = 0; while (P[2].w == vu && i++ < 25) Sleep(1); vu = P[2].w; }        /* une image du jeu par image de l'ecran : ni trop vite, ni temps mort */
    return 0;
}
static M(HRESULT) d_reset(T, u32 *p) { if (BO[0]) p[0] = LARGE, p[1] = 480; if (p[0]) L = p[0]; if (p[1]) H = p[1]; CMD(INIT, L, H); return 0; }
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
/* ---------- Alice 2 : ecran large, boutons rentres, sauvegarde automatique ---------- */
int groupe __asm__("_groupe"); static int ax, ay;      /* groupe de boutons en cours de dessin : 1 = gauche, 2 = barre MODE */
/* boite aux lettres avec la page : memes cases que pour Alice 1 */
static u8 bouge[8192];
static const u8 *decale(const u8 *q, u32 k) {
    u32 i; if (!groupe || groupe > 2 || k * pas > sizeof bouge) return q; copie(bouge, q, k * pas);
    for (i = 0; i < k; i++) { float *v = (float *)(bouge + i * pas); v[0] += (float)ax; v[1] += (float)ay; } return bouge;
}
static void entete(u32 type, u32 n, u32 p, u32 octs) {
    u32 v[] = { DRAW, type, n, p, fvf, tex0 ? tex0->id : 0, rs[27], rs[19], rs[20], (rs[15] & 1) | (rs[24] & 0xff) << 8, ts[0][1], ts[0][4], ts[0][16], ts[0][13], octs };
    if (groupe == 3) v[9] |= 0x20000; else if (groupe == 1 || groupe == 2) v[9] |= 0x10000 | (H + ay) << 20;      /* rien sous le bas du groupe */
    place(sizeof v + octs); mots(sizeof v / 4, v);
}
static M(HRESULT) d_draw(T, u32 type, u32 deb, u32 n) { u32 k = sommets(type, n); if (!vb || !n) return 0; entete(type, k, pas, k * pas); octets(decale(vb->mem + deb * pas, k), k * pas); return 0; }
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
    init(); if (BO[0]) p[0] = LARGE, p[1] = 480; if (p[0]) L = p[0]; if (p[1]) H = p[1]; fen = p[6] ? (HWND)p[6] : h;
    coller();
    rs[27] = 0; rs[19] = 2; rs[20] = 1; ts[0][1] = 4; ts[0][4] = 2; ts[0][13] = ts[0][14] = 1;
    CMD(INIT, L, H); dev[0] = vdev; *r = dev; return 0;
}
static M(u32) i_ref(T) { return 1; }
static M(HRESULT) i_dt(T, u32 a, u32 b, u32 c, u32 d, u32 e) { return 0; }
static M(HRESULT) i_df(T, u32 a, u32 b, u32 c, u32 d, u32 e, u32 f) { return 0; }
static void *vd3d[] = { F(d_qi), F(i_ref), F(i_ref), F(z2), F(i_ref), F(i_id), F(i_nb), F(i_enum), F(i_dmode), F(i_dt), F(i_df), F(i_dt), F(i_dt), F(i_caps), F(z2), F(i_create) };

#define V(a) (*(volatile int *)(a))
/* Le jeu accumule ses dessins avant de les envoyer : on vide ce qui attend a l'entree et a la sortie de chaque groupe.
   groupes : 0 jardin, 1 boutons de gauche, 2 barre MODE, 3 fixe a l'ecran (texte, fenetres) */
u32 pile[32] __asm__("_pile"); int prof __asm__("_prof"); static int gpile[32];
#define VIDER() ((void (__thiscall *)(void *))0x434940)((void *)0x92da98)
void entrer(int g) __asm__("_entrer"); void sortir(void) __asm__("_sortir");
void entrer(int g) { gpile[prof & 31] = groupe; if (groupe) return; VIDER(); groupe = g; ax = (int)BO[g == 2 ? 18 : 16] + (g == 2 ? LARGE - 664 : 0); ay = (int)BO[17]; }
void sortir(void) { int g = gpile[prof & 31]; if (g != groupe) { VIDER(); groupe = g; } }
#define DESSIN(n, t, g) __attribute__((naked)) static void n(void) { __asm__("movl _prof, %eax\n popl _pile(,%eax,4)\n incl _prof\n pushl %ecx\n pushl $" #g "\n call _entrer\n addl $4, %esp\n popl %ecx\n movl $" #t ", %eax\n call *%eax\n pushl %eax\n call _sortir\n popl %eax\n decl _prof\n pushl $0\n pushl %ecx\n movl _prof, %ecx\n movl _pile(,%ecx,4), %ecx\n movl %ecx, 4(%esp)\n popl %ecx\n ret"); }
DESSIN(g280, 0x43f280, 1) DESSIN(g2d0, 0x43f2d0, 1) DESSIN(g160, 0x43f160, 1) DESSIN(g340, 0x43d340, 1) DESSIN(d280, 0x43f280, 2) DESSIN(d160, 0x43f160, 2)
DESSIN(f280, 0x43f280, 3) DESSIN(f2d0, 0x43f2d0, 3) DESSIN(f340, 0x43d340, 3) DESSIN(fa, 0x4161a0, 3) DESSIN(fb, 0x413ab0, 5)      /* bulles : elles suivent leur personnage, donc le jardin */
 DESSIN(fc, 0x41ff50, 3) DESSIN(fd, 0x4264d0, 3) DESSIN(fe, 0x427400, 5)
/* zones a toucher : on deplace le rectangle verifie par le jeu */
#define ZONE(n, t, c, plus) __attribute__((naked)) static void n(void) { __asm__("movl _BO+" #c ", %eax\n addl $" #plus ", %eax\n addl %eax, 4(%esp)\n movl _BO+68, %eax\n addl %eax, 8(%esp)\n movl $" #t ", %eax\n jmp *%eax"); }
ZONE(zg, 0x42ed60, 64, 0) ZONE(zd, 0x42ed60, 72, 360) ZONE(zh, 0x42e080, 64, 0)
static int bon; static float limite = LARGE;      /* largeur utile : celle de l'ecran, ou de la carte si elle est plus petite */
static void octet(u32 a, u8 v, u8 n) { if (*(u8 *)a == v) *(u8 *)a = n; }
static void mot(u32 a, u32 v, u32 n) { if (*(u32 *)a == v) *(u32 *)a = n; }
static void appel(u32 a, u32 t, void *f) { if (*(u8 *)a == 0xe8 && a + 5 + *(int *)(a + 1) == t) *(int *)(a + 1) = (int)f - (int)a - 5; else bon = 0; }
static void adapter(void) {
    static const u32 G280[] = { 0x42d0cc, 0x42d144, 0x42d353, 0x42d3a2, 0x42d4db, 0x42d4f8, 0x42d682, 0x42d6c5, 0x42d793 }, G160[] = { 0x42d1fb, 0x42d277, 0x42d652, 0x42d89f }, G2D0[] = { 0x42d29a, 0x42d327, 0x42d3c7, 0x42d40e, 0x42d454, 0x42d750, 0x42d819 }, G340[] = { 0x42d2ea, 0x42d4a1, 0x42d736, 0x42d7ff, 0x42d900 };
    static const u32 ZG[] = { 0x42bd79, 0x42bd95, 0x42bde7, 0x42be19, 0x42c0c5, 0x42c142, 0x42c171, 0x42c355 };
    DWORD d; u32 i; if (V(0x95ef04) != 640 || V(0x9652e8) != 480) return;      /* autre version du jeu : on ne touche a rien */
    VirtualProtect((void *)0x401000, 0x4a000, PAGE_EXECUTE_READWRITE, &d); bon = 1;
    for (i = 0; i < 9; i++) appel(G280[i], 0x43f280, g280); for (i = 0; i < 4; i++) appel(G160[i], 0x43f160, g160); for (i = 0; i < 7; i++) appel(G2D0[i], 0x43f2d0, g2d0); for (i = 0; i < 5; i++) appel(G340[i], 0x43d340, g340);
    appel(0x42d917, 0x43f280, d280); appel(0x42d935, 0x43f280, d280); appel(0x42d961, 0x43f280, d280); appel(0x42d9c7, 0x43f160, d160);
    for (i = 0; i < 8; i++) appel(ZG[i], 0x42ed60, zg); appel(0x42c088, 0x42e080, zh); appel(0x42c4db, 0x42ed60, zd); appel(0x42c510, 0x42ed60, zd);
    {   /* tous les autres appels fixes a l'ecran */
        static const struct { u32 t; void (*f)(void); } X[] = { { 0x43f280, f280 }, { 0x43f2d0, f2d0 }, { 0x43d340, f340 } }; u8 *p;
        for (p = (u8 *)0x401000; p < (u8 *)0x449000; p++) if (*p == 0xe8) { u32 t = (u32)p + 5 + *(u32 *)(p + 1); if (t - 0x43d340 <= 0x43f2d0 - 0x43d340) for (i = 0; i < 3; i++) if (t == X[i].t) *(int *)(p + 1) = (int)X[i].f - (int)p - 5; }
    }
    appel(0x42db70, 0x4161a0, fa); appel(0x42db6b, 0x413ab0, fb); appel(0x42db84, 0x41ff50, fc); appel(0x42db89, 0x4264d0, fd); appel(0x42db8e, 0x427400, fe);
    V(0x95ef04) = LARGE; mot(0x41de87, 639, LARGE - 1); mot(0x41dec3, 630, LARGE - 10); octet(0x41e003, 0xec, 0xe0); octet(0x40c89d, 0xec, 0xe0); mot(0x4076d0, 640, LARGE); mot(0x41e02b, 0x44b38c, (u32)&limite); if (*(u8 *)0x401e0c == 0xe8) { u8 *q = (u8 *)0x401e0c; for (i = 0; i < 5; i++) q[i] = 0x90; }      /* fleche de souris : inutile au doigt */
    { static const u32 k = 0x5a17c3e9; volatile u32 a = 0x43494c41 ^ k, b = 0x4f425f45 ^ k, c = 0x3145545f ^ k, e = 0x5a5a7e21 ^ k; BO[0] = a ^ k; BO[1] = b ^ k; BO[2] = c ^ k; BO[3] = e ^ k; }
    BO[20] = bon;
}
/* une fois par image, dans le fil du jeu */
static void chaqueImage(void) {
    static u32 t0; static int avant = -1; int dedans = V(0x928dc4) == 0 && V(0x929a50) != 0, etat = dedans ? 0 : V(0x928dc4) ? V(0x928dc4) : 99; u32 t; if (!BO[0]) return;
    if (BO[6] == 1) { V(0x966294) = BO[7]; V(0x966298) = BO[8]; BO[6] = 0; }
    { u8 *c = *(u8 **)0x44db98; if (c) { BO[21] = c[0x25] * 32; BO[22] = c[0x26] * 32; limite = BO[21] < LARGE ? BO[21] : LARGE; } }
    BO[9] = V(0x966294); BO[10] = V(0x966298); BO[4] = etat; BO[5] = V(0x929a50); BO[23] = V(0x92b740); t = GetTickCount();
    if (dedans && avant != 0) t0 = t;
    if (BO[11] == 1 || (dedans && t - t0 > 10000)) {
        t0 = t; BO[11] = 0; if (dedans) ((void (*)(int))0x418dd0)(V(0x929a58)); ((void (*)(int))0x417e60)(0); BO[12]++;
    }
    avant = etat;
}
static void son(void) {      /* le melangeur MMX de FMOD sort du silence dans le moteur web : on prend celui qui calcule en virgule flottante */
    HMODULE h = GetModuleHandleA("fmod.dll"); int (__stdcall *m)(int) = h ? (void *)GetProcAddress(h, "_FSOUND_SetMixer@4") : 0; if (m) m(5);
}
__declspec(dllexport) void *__stdcall Direct3DCreate8(u32 v) {
    son(); init(); adapter();
    tas = GetProcessHeap(); L = GetSystemMetrics(0); H = GetSystemMetrics(1); d3d[0] = vd3d; return d3d;
}
BOOL WINAPI DllMainCRTStartup(HINSTANCE h, DWORD r, LPVOID p) { return TRUE; }
