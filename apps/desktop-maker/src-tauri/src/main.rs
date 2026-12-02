// 发布版不弹出控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::File;
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// 边写盘导出会话：先写 `.part`，成功再改名；取消则删掉 `.part`
struct ExportSession {
    final_path: PathBuf,
    part_path: PathBuf,
    file: File,
}

struct MakerState {
    export: Mutex<Option<ExportSession>>,
    /// 最近一次选中的文件夹。读文件只允许落在这个目录里
    folder: Mutex<Option<PathBuf>>,
}

fn part_path_for(target: &std::path::Path) -> Result<PathBuf, String> {
    let name = target
        .file_name()
        .ok_or_else(|| "目标路径没有文件名".to_string())?;
    let mut temp_name = std::ffi::OsString::from(".");
    temp_name.push(name);
    temp_name.push(".part");
    Ok(target.with_file_name(temp_name))
}

fn clear_export(session: &mut Option<ExportSession>, keep_part: bool) {
    if let Some(current) = session.take() {
        drop(current.file);
        if !keep_part {
            let _ = std::fs::remove_file(&current.part_path);
        }
    }
}

/// 弹出系统「另存为」对话框，把请求体（原始字节）写到用户选的位置。
/// 文件名在请求头 x-file-name 里，经过百分号编码。用户取消时返回 false，写入成功返回 true。
#[tauri::command]
async fn save_file(app: tauri::AppHandle, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("缺少文件内容".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|value| value.to_str().ok())
        .map(|encoded| percent_encoding::percent_decode_str(encoded).decode_utf8_lossy().into_owned())
        .unwrap_or_else(|| "film.qyp".into());

    // 保存影片包和导出 MP4 共用这个命令，按扩展名选对话框的文件类型
    let (label, extensions): (&str, &[&str]) = if name.to_lowercase().ends_with(".mp4") {
        ("MP4 视频", &["mp4"])
    } else {
        ("qyp 影片", &["qyp"])
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name(name)
        .add_filter(label, extensions)
        .blocking_save_file();
    let Some(target) = picked else {
        return Ok(false);
    };
    let path = target.into_path().map_err(|e| e.to_string())?;
    qy_desktop_common::write_atomically(&path, data).map_err(|e| format!("保存失败：{e}"))?;
    Ok(true)
}

/// 边写盘导出：选保存路径并打开 `.part`。用户取消返回 false。
#[tauri::command]
async fn begin_export_mp4(app: tauri::AppHandle, file_name: String) -> Result<bool, String> {
    let state = app.state::<MakerState>();
    {
        let mut guard = state.export.lock().map_err(|_| "导出会话被占用".to_string())?;
        clear_export(&mut guard, false);
    }

    let name = if file_name.to_lowercase().ends_with(".mp4") {
        file_name
    } else {
        format!("{file_name}.mp4")
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name(name)
        .add_filter("MP4 视频", &["mp4"])
        .blocking_save_file();
    let Some(target) = picked else {
        return Ok(false);
    };
    let final_path = target.into_path().map_err(|e| e.to_string())?;
    let part_path = part_path_for(&final_path)?;
    if part_path.exists() {
        std::fs::remove_file(&part_path).map_err(|e| format!("无法清理临时文件：{e}"))?;
    }
    let file = File::create(&part_path).map_err(|e| format!("无法创建临时文件：{e}"))?;
    let mut guard = state.export.lock().map_err(|_| "导出会话被占用".to_string())?;
    *guard = Some(ExportSession {
        final_path,
        part_path,
        file,
    });
    Ok(true)
}

/// 向当前导出会话写入一段数据；偏移在请求头 x-write-position
#[tauri::command]
async fn write_export_mp4(app: tauri::AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("缺少文件内容".into());
    };
    let position = request
        .headers()
        .get("x-write-position")
        .and_then(|value| value.to_str().ok())
        .and_then(|text| text.parse::<u64>().ok())
        .ok_or_else(|| "缺少写入偏移".to_string())?;
    let state = app.state::<MakerState>();
    let mut guard = state.export.lock().map_err(|_| "导出会话被占用".to_string())?;
    let session = guard.as_mut().ok_or_else(|| "没有进行中的导出".to_string())?;
    session
        .file
        .seek(SeekFrom::Start(position))
        .map_err(|e| format!("定位失败：{e}"))?;
    session.file.write_all(data).map_err(|e| format!("写入失败：{e}"))?;
    Ok(())
}

/// 导出成功：刷新并改名为正式文件
#[tauri::command]
async fn finish_export_mp4(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<MakerState>();
    let mut guard = state.export.lock().map_err(|_| "导出会话被占用".to_string())?;
    let Some(mut session) = guard.take() else {
        return Err("没有进行中的导出".into());
    };
    session.file.flush().map_err(|e| format!("刷新失败：{e}"))?;
    drop(session.file);
    if let Err(error) = std::fs::rename(&session.part_path, &session.final_path) {
        let _ = std::fs::remove_file(&session.part_path);
        return Err(format!("保存失败：{error}"));
    }
    Ok(())
}

fn collect_folder(root: &Path, out: &mut Vec<(String, u64)>) -> Result<(), String> {
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let entries = std::fs::read_dir(&dir).map_err(|error| format!("无法读取文件夹：{error}"))?;
        for entry in entries {
            let entry = entry.map_err(|error| format!("无法读取文件夹：{error}"))?;
            let path = entry.path();
            let kind = entry.file_type().map_err(|error| format!("无法读取文件夹：{error}"))?;
            if kind.is_dir() {
                stack.push(path);
                continue;
            }
            if !kind.is_file() {
                continue;
            }
            let relative = path.strip_prefix(root).map_err(|_| "路径超出所选文件夹".to_string())?;
            let text = relative.to_string_lossy().replace('\\', "/");
            if text.is_empty() || text.contains('\0') {
                continue;
            }
            let modified_ms = entry
                .metadata()
                .ok()
                .and_then(|meta| meta.modified().ok())
                .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|duration| duration.as_millis() as u64)
                .unwrap_or(0);
            out.push((text, modified_ms));
        }
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(())
}

fn resolve_inside(root: &Path, relative: &str) -> Result<PathBuf, String> {
    if relative.is_empty() || relative.contains('\0') || relative.starts_with('/') || relative.starts_with('\\') {
        return Err("路径无效".into());
    }
    let root = root.canonicalize().map_err(|error| format!("无法读取文件夹：{error}"))?;
    let candidate = root.join(relative);
    let file = candidate.canonicalize().map_err(|error| format!("无法读取文件：{error}"))?;
    if !file.starts_with(&root) {
        return Err("路径超出所选文件夹".into());
    }
    Ok(file)
}

/// 弹出系统文件夹对话框，返回其中每个文件的相对路径和修改时间（毫秒）。用户取消时返回空列表。
#[tauri::command]
async fn pick_media_folder(app: tauri::AppHandle) -> Result<Vec<(String, u64)>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let Some(file) = picked else {
        return Ok(Vec::new());
    };
    let root = file.into_path().map_err(|error| error.to_string())?;
    let root = root.canonicalize().map_err(|error| format!("无法读取文件夹：{error}"))?;
    let mut names = Vec::new();
    collect_folder(&root, &mut names)?;
    let state = app.state::<MakerState>();
    let mut guard = state.folder.lock().map_err(|_| "文件夹状态被占用".to_string())?;
    *guard = Some(root);
    Ok(names)
}

/// 读取最近一次所选文件夹里的一个文件。路径必须落在该文件夹内。
#[tauri::command]
async fn read_folder_file(app: tauri::AppHandle, path: String) -> Result<Response, String> {
    let state = app.state::<MakerState>();
    let root = {
        let guard = state.folder.lock().map_err(|_| "文件夹状态被占用".to_string())?;
        guard.clone().ok_or_else(|| "还没有选择文件夹".to_string())?
    };
    let full = resolve_inside(&root, &path)?;
    let bytes = std::fs::read(&full).map_err(|error| format!("无法读取文件：{error}"))?;
    Ok(Response::new(bytes))
}

/// 导出取消或失败：关闭并删除 `.part`
#[tauri::command]
async fn abort_export_mp4(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<MakerState>();
    let mut guard = state.export.lock().map_err(|_| "导出会话被占用".to_string())?;
    clear_export(&mut guard, false);
    Ok(())
}

fn main() {
    qy_desktop_common::with_opener(tauri::Builder::default())
        .plugin(tauri_plugin_dialog::init())
        .manage(MakerState {
            export: Mutex::new(None),
            folder: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            save_file,
            begin_export_mp4,
            write_export_mp4,
            finish_export_mp4,
            abort_export_mp4,
            pick_media_folder,
            read_folder_file,
            qy_desktop_common::commands::set_title,
            qy_desktop_common::commands::open_url
        ])
        .run(tauri::generate_context!())
        .expect("启动青云制作器失败");
}
