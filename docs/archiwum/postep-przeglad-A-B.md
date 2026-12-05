# Postęp – paczki A i B przeglądu intuicyjności (1.54.0, 1.55.0)

Przeniesione z `docs/postep.md` (punkt 30) 5.12.

30. **Paczki A i B przeglądu intuicyjności jednym ciągiem (D964–D973; 5.12) – OBIE WYDANE.** Przed etapem: pytania odpowiedziane – dwa wydania
    (A → 1.54.0, B → 1.55.0, D964), blok obok jedzie z blokiem (D965), stopka panelu bloku (D966), menu bloku (D967); w trakcie D968
    (ekran bez arkusza kończy się nad klawiaturą), D969–D972 (teksty menu, blok obok jak każdy blok grupy, pełna grupa, powód pod pozycją).
    - **A – 1.54.0 (T5240–T5250):** `wykonawca-sonnet`, drzewo `w154a` (gałąź `claude/1.54-belka` → gałąź sesji). Belka sześciu równych
      pozycji, `@capacitor/keyboard` 8.0.6 (`resize: none`, hak `useKeyboardInset`, `minNative` 1.54.0 – nowy plik z AltStore), belka pod
      „Szukaj”. `/code-review` high r1 (6 znalezisk) → r2 (2 ważne, 5 nitów) – poprawione z testami; r3 pominięta (poprawki lokalne). Lokalnie:
      typecheck, unit 9325 (1 pada tylko jako root – `config.test.ts` chmod), build+lint, E2E PC 196, E2E telefonu 139 (`smoke`/`phone.spec`
      – 404 favicony w tej piaskownicy, padają też na `main`; `tel6` „przytrzymanie bez ruchu” chwiejny pod obciążeniem). Czas ok. 2 h 50.
      **WYDANE** 5.12 16:21 (PR #147, `main` eb54cd36, `v1.54.0`); CI: dwa chwiejne testy (`tests/fs/ritual.test.ts` – wyścig w teście,
      poprawiony T5251; `tests/fs/horizon.test.ts` – ponowienie, zgłoszone osobne zadanie). Odbiór TEL-13.1–13.7. **Uwagi na później:** `przeglad-tel-makiety.spec.ts` ma stare selektory koła „+”;
      dubel `keyboardDidHide`/`WillHide` (nieszkodliwy); WKWebView `visualViewport.scale` – sprawdzić na iPhonie.
    - **B – 1.55.0 (T5280–T5316):** **WYDANE** 5.12 20:16 (PR #148, `main` 2a823cdc, `v1.55.0`; CI: test stopki arkusza – tolerancja 2 px, T5316). `wykonawca-opus`, drzewo `w155b` (usunięte). `/code-review` xhigh: r1 – 8 ważnych,
      r2 – 6, r3 – 6 (lustro `putBlock`, `besideDue` w jednym przebiegu, „Cofnij” wraca, blok bez grupy, zdjęty pierwszy, remis bazy) +
      T5308 (głowa zaczęta sama = głowa grupy), r4 (wyjątek D551 – r3 znalazła odtworzone błędy silnika) – 4 ważne (start po końcu grupy,
      „Odcinam się”, pełna grupa przy szybkich dotknięciach, wstrzymanie stopki per blok) + T5311–T5313; wszystko z testami czerwonymi
      przed. Tekst paska D970 zatwierdzony (5.12). Lokalnie: unit 9420 (1 – root), build+lint. `RULES_VERSION` 29. **Uwagi na później:**
      remis bazy przy dwóch kliknięciach w tej samej minucie (T5305); T5309 zachowawcze (start bloku obok do ~10 min później przy końcu
      innego bloku grupy); wspólny `keyGuard` stopki (400 ms). Odbiór 1.55.0-OS.1–6, TEL-14.1–14.4.
