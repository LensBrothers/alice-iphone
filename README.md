# alice-iphone

Page qui fait rouler un vieux jeu Windows dans Safari, avec contrôles tactiles et sauvegarde synchronisée.
**Ce dépôt ne contient ni le jeu, ni les sauvegardes, ni la clé.** Tout ça vit dans un dépôt privé.

- `app.js` : lancement, plein écran, doigts, sauvegarde automatique
- `retouches.js` : octets changés en mémoire (écran large, sauvegarde du jeu aux 10 secondes)
- `sync.js` : lecture et envoi de la partie (API GitHub)
- `moteur/` : [Boxedwine](https://github.com/danoon2/Boxedwine) 18R2 (GPL-2.0) et Wine 1.7 (LGPL-2.1), non modifiés, tirés de [exebrowser](https://github.com/andrewnakas/exebrowser). Le code source est à ces adresses.

Licence : GPL-2.0.
- `gpu.js`, `dll/` : affichage par WebGL (alice.dll remplace DirectDraw pour Alice 1, d3d8.dll remplace Direct3D 8 pour Alice 2)
