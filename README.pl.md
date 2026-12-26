# Tofu kontra Kucharz

[English version](README.md)

Gra 3D w przeglądarce (Three.js + Vite). Wszystko jest generowane w kodzie: modele, tekstury, dźwięk i muzyka.

    npm install
    npm run dev      # http://localhost:5188
    npm run build    # gotowa wersja w dist/ (wymaga serwera HTTP)
    npm test         # testy fizyki i cięcia

Sterowanie: ← → lub A/D unik, ↑/W/spacja skok, ↓/S rozpłaszczenie, Esc/P pauza, M dźwięk. Na telefonie: przeciąganie i gesty góra/dół.

## Domain Expansion

W połowie deski kucharz rozwija swoją domenę (ukłon w stronę *Jujutsu Kaisen*): krótka scena, kuchnia tonie w mroku, a demon tnie dużo szybciej. Odcinek można włączyć lub wyłączyć na ekranie startowym, w pauzie i po zakończeniu gry; przeglądarka zapamiętuje wybór.

## Publikacja

Każdy push na `main` uruchamia testy i build (`.github/workflows/pages.yml`). Jeśli repo jest publiczne, a źródłem Pages jest GitHub Actions, workflow publikuje też grę na GitHub Pages.

## Gdzie co jest

- `src/physics/slicer.js` – cięcie siatki płaszczyzną, z domykaniem przekroju i liczeniem objętości
- `src/physics/softbody.js` – ciało miękkie (XPBD, neo-Hookean); `mu` = sztywność, `damp` = tłumienie falowania
- `src/game/jelly.js` – materiał tofu, buzia, sterowanie, odcinanie kawałków
- `src/game/slashes.js` – wygląd cięć i wzory ataków (`W` – fale, `PH` – fazy i przerwy między falami, `travel` – czas lotu cięcia; `DW` i `DOMAIN` – fale, zasięg i tempo Domain Expansion)
- `src/i18n.js` – teksty EN/PL (domyślnie angielski)
- `src/world/` – kuchnia, kucharz, tekstury
- `src/cutscenes.js` – intro, Domain Expansion, przegrana, wygrana
- `src/main.js` – pętla gry, kamera; `LEN` = długość deski, `V0`/`V1` = prędkość biegu
- `test/bot.js`, `test/sheet.js` – bot przechodzący grę i podgląd klatek (konsola przeglądarki, tryb dev)
