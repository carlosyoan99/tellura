//! Tellura (escritorio). La interfaz y el juego son la aplicación web de siempre; Rust solo
//! aporta el guardado de mundos en archivos del disco, con escritura atómica y validación.
//!
//! Límite de responsabilidades: Rust no conoce la lógica del juego; solo persiste y sirve
//! bytes ya validados por formato. El contrato binario está en `store` y en
//! `docs/ESCRITORIO-TAURI.md`.
mod store;

use std::sync::{Arc, Mutex};

use store::Store;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{Manager, State};

/// Estado compartido: el almacén y un cerrojo que serializa las escrituras.
struct AppStore {
    store: Store,
    lock: Mutex<()>,
}

type Shared<'a> = State<'a, Arc<AppStore>>;

/// Ejecuta trabajo de disco fuera del hilo principal y con el cerrojo del almacén.
async fn blocking<T, F>(state: &Shared<'_>, f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&Store) -> Result<T, String> + Send + 'static,
{
    let app = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = app
            .lock
            .lock()
            .map_err(|_| "almacén bloqueado por un error anterior".to_string())?;
        f(&app.store)
    })
    .await
    .map_err(|e| format!("tarea de disco interrumpida: {e}"))?
}

/// Lista de registros de mundo (JSON de un array).
#[tauri::command]
async fn list_worlds(state: Shared<'_>) -> Result<String, String> {
    blocking(&state, |s| s.list()).await
}

/// Registro de un mundo (JSON) o `null`.
#[tauri::command]
async fn get_world(state: Shared<'_>, id: String) -> Result<Option<String>, String> {
    blocking(&state, move |s| s.get(&id)).await
}

/// Chunks modificados de un mundo, en el formato binario del contrato (ver `docs/ESCRITORIO-TAURI.md`).
#[tauri::command]
async fn get_chunks(state: Shared<'_>, id: String) -> Result<Response, String> {
    blocking(&state, move |s| s.chunks(&id)).await.map(Response::new)
}

/// Guarda un mundo y sus chunks. El cuerpo es el paquete binario del contrato.
#[tauri::command]
async fn save_world(state: Shared<'_>, request: Request<'_>) -> Result<(), String> {
    let data = match request.body() {
        InvokeBody::Raw(bytes) => bytes.clone(),
        InvokeBody::Json(_) => return Err("se esperaba un cuerpo binario".to_string()),
    };
    blocking(&state, move |s| s.save(&data)).await
}

#[tauri::command]
async fn delete_world(state: Shared<'_>, id: String) -> Result<(), String> {
    blocking(&state, move |s| s.delete(&id)).await
}

/// Carpeta donde se guardan los mundos (se muestra en la pantalla de mundos).
#[tauri::command]
fn data_dir(state: Shared<'_>) -> String {
    state.store.root().display().to_string()
}

/// Cierra la aplicación de escritorio.
#[tauri::command]
fn exit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?.join("worlds");
            let store = Store::new(dir)?;
            app.manage(Arc::new(AppStore { store, lock: Mutex::new(()) }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_worlds,
            get_world,
            get_chunks,
            save_world,
            delete_world,
            data_dir,
            exit_app
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar Tellura");
}
