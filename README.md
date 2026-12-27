# IronTrack

Applicazione Android all-in-one (React Native + Expo SDK 54 + TypeScript) per palestra, alimentazione, monitoraggio progressi, galleria foto con data reale EXIF e analisi biomeccanica delle leve.

## Architettura Local-First (Pronta per Firebase)

In questa fase l'app funziona **100% offline/locale**:
- **SQLite (`expo-sqlite`)**: esercizi (`yuhonas/free-exercise-db`, 897 esercizi bundled offline), schede, sessioni, serie, diario nutrizionale, profili biomeccanici, misurazioni corporee, metadati foto progresso e mock social locale.
- **File System (`expo-file-system`)**: archiviazione locale persistente delle foto progresso.
- **Secure Store (`expo-secure-store`)**: salvataggio cifrato locale della API Key utente (Gemini o OpenAI Vision).

### Livello di astrazione (Repository Pattern)
- `src/services/storage/` — interfacce `ExerciseRepository`, `WorkoutRepository`, `NutritionRepository`, `BiomechanicsRepository`, `ProgressRepository`, `ProfileRepository`, `MediaStorageProvider` + implementazioni SQLite.
- `src/services/sync/` — interfaccia `SyncService` + implementazione `LocalSyncService`.
- `src/services/social/` — interfaccia `SocialRepository` + implementazione `LocalSocialRepository`.
- `src/services/index.ts` — unico punto in cui sostituire i provider locali con Firebase (Auth, Firestore, Storage).

## Funzionalità principali
1. **Home (Dashboard)**: calorie rimanenti, anelli macro P/C/F, allenamento pianificato, streak e accesso rapido a scanner/convertitore.
2. **Allenamento**: schede personalizzabili, sessione attiva con timer durata e recupero automatico, suggerimento carico precedente, RPE/cedimento e tasto **"Sostituisci con equivalente"**.
3. **Esercizi & Biomeccanica**: 897 esercizi offline filtrabili + creazione custom, scanner AI macchinari, laboratorio biomeccanico con curva di forza normalizzata per 10 kg ($F(\theta)$ in N o kg-eq), lavoro meccanico ($W$ in J), potenza ($P$ in W), energia serie e convertitore di carico equivalente tra due profili.
4. **Nutrizione**: diario diviso per pasti, obiettivi macro e **Scanner Calorie AI** con slider porzione e modifica manuale prima del salvataggio.
5. **Progressi & Social**: grafici peso e volume, foto progresso con overlay fantasma in-app, importazione galleria con lettura **EXIF (`DateTimeOriginal`)** + date picker obbligatorio, confronto Prima/Dopo ordinato per `captured_at`, sistema amici privato con 3 toggle granulari (default privato).

## Build APK automatica (GitHub Actions)
Ogni push su `main` avvia `.github/workflows/build-apk.yml` su `ubuntu-latest` (Node 20, Java 17, `ANDROID_HOME` preinstallato, `expo prebuild --platform android --no-install`, `./gradlew assembleRelease` con fallback `assembleDebug`) caricando l'APK sia come **Artifact** sia come **GitHub Release**.

## Aggiornamento dataset esercizi
```bash
node scripts/sync-exercise-db.mjs
```

## Configurazione AI Vision
Apri **Home → Impostazioni** nell'app e inserisci la tua API Key **Gemini** (consigliata) o **OpenAI**. La chiave resta esclusivamente nel `SecureStore` locale del dispositivo.
