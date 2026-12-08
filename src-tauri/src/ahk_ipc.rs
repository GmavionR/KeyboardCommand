use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

const PIPE_PATH: &str = r"\\.\pipe\AhkIpc.Sachin";
const CONNECT_TIMEOUT: Duration = Duration::from_millis(200);
const RPC_TIMEOUT: Duration = Duration::from_millis(800);

static NEXT_REQ_ID: AtomicU64 = AtomicU64::new(1);

/// 与 AHK GetAllCommandsAsString() 输出字段完全对齐
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AhkCommandItem {
    pub name: String,
    #[serde(default)]
    pub hs_trigger: String,
    #[serde(default)]
    pub desc: String,
}

#[derive(Serialize)]
struct RpcRequest<'a, T: Serialize> {
    id: String,
    action: &'a str,
    payload: T,
}

#[derive(Deserialize)]
struct RpcResponse<T> {
    #[allow(dead_code)]
    id: String,
    ok: bool,
    data: Option<T>,
    error: Option<String>,
}

fn open_pipe_with_retry(pipe_path: &str, timeout: Duration) -> std::io::Result<std::fs::File> {
    let deadline = Instant::now() + timeout;
    loop {
        match OpenOptions::new().read(true).write(true).open(pipe_path) {
            Ok(f) => return Ok(f),
            Err(e) => match e.raw_os_error() {
                // 231 = ERROR_PIPE_BUSY: 所有槽位瞬间忙，短暂退避重试
                Some(231) if Instant::now() < deadline => {
                    thread::sleep(Duration::from_millis(5));
                    continue;
                }
                // 2 = ERROR_FILE_NOT_FOUND: AHK 未启动，立即失败
                _ => return Err(e),
            },
        }
    }
}

pub fn call_ahk_blocking_on<P: Serialize, R: for<'de> Deserialize<'de>>(
    pipe_path: &str,
    action: &str,
    payload: P,
) -> Result<R, String> {
    let mut pipe = open_pipe_with_retry(pipe_path, CONNECT_TIMEOUT)
        .map_err(|e| format!("无法连接 AHK IPC 服务 ({pipe_path}): {e}"))?;

    let req_id = NEXT_REQ_ID.fetch_add(1, Ordering::Relaxed).to_string();
    let req = RpcRequest {
        id: req_id,
        action,
        payload,
    };

    let mut line = serde_json::to_string(&req).map_err(|e| format!("序列化请求失败: {e}"))?;
    line.push('\n');

    pipe.write_all(line.as_bytes())
        .map_err(|e| format!("写入 AHK 管道失败: {e}"))?;
    pipe.flush()
        .map_err(|e| format!("刷新 AHK 管道失败: {e}"))?;

    let mut reader = BufReader::new(pipe);
    let mut resp_line = String::new();
    let n = reader
        .read_line(&mut resp_line)
        .map_err(|e| format!("读取 AHK 响应失败: {e}"))?;

    if n == 0 {
        return Err("AHK 提前关闭了管道连接（未返回数据）".to_string());
    }

    let resp: RpcResponse<R> = serde_json::from_str(&resp_line)
        .map_err(|e| format!("解析 AHK 返回的 JSON 失败: {e}"))?;

    if resp.ok {
        resp.data
            .ok_or_else(|| "AHK 返回 ok=true 但缺少 data 字段".to_string())
    } else {
        Err(resp.error.unwrap_or_else(|| "AHK 返回未知错误".to_string()))
    }
}

/// 带超时保护的通用调用：即使 AHK 刚好卡在 MsgBox / 阻塞操作上，也不会拖死调用方线程
pub fn call_ahk<P, R>(action: &str, payload: P) -> Result<R, String>
where
    P: Serialize + Send + 'static,
    R: for<'de> Deserialize<'de> + Send + 'static,
{
    let action = action.to_string();
    let (tx, rx) = mpsc::sync_channel(1);

    thread::spawn(move || {
        let res = call_ahk_blocking_on::<P, R>(PIPE_PATH, &action, payload);
        let _ = tx.send(res);
    });

    rx.recv_timeout(RPC_TIMEOUT)
        .map_err(|_| format!("调用 AHK ({RPC_TIMEOUT:?}) 超时，可能 AHK 正在弹窗或阻塞"))?
}

/// 拉取全部 AHK 命令并按名称排序
pub fn fetch_all_commands() -> Result<Vec<AhkCommandItem>, String> {
    let map: HashMap<String, AhkCommandItem> = call_ahk("commands.list", serde_json::json!({}))?;
    let mut items: Vec<AhkCommandItem> = map.into_values().collect();
    items.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(items)
}

/// 通知 AHK 执行指定命令（传入 panel_hwnd 做焦点安全保护）
pub fn exec_command(name: &str, panel_hwnd: isize) -> Result<bool, String> {
    let val: serde_json::Value = call_ahk(
        "commands.exec",
        serde_json::json!({
            "name": name,
            "panelHwnd": panel_hwnd
        }),
    )?;
    Ok(val
        .as_bool()
        .unwrap_or_else(|| val.as_i64().map(|n| n != 0).unwrap_or(false)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_commands_list_response() {
        let raw = r#"{"id":"1","ok":true,"data":{"tips":{"name":"tips","hsTrigger":"::tips","desc":"中文提示"},"plain":{"name":"plain"}}}"#;
        let resp: RpcResponse<HashMap<String, AhkCommandItem>> =
            serde_json::from_str(raw).expect("valid response json");
        assert!(resp.ok);
        let data = resp.data.unwrap();
        assert_eq!(data.len(), 2);
        assert_eq!(data["tips"].hs_trigger, "::tips");
        assert_eq!(data["tips"].desc, "中文提示");
        assert_eq!(data["plain"].hs_trigger, "");
        assert_eq!(data["plain"].desc, "");
    }

    #[test]
    fn parses_error_response() {
        let raw = r#"{"id":"2","ok":false,"error":"unknown action: foo"}"#;
        let resp: RpcResponse<serde_json::Value> =
            serde_json::from_str(raw).expect("valid error json");
        assert!(!resp.ok);
        assert_eq!(resp.error.as_deref(), Some("unknown action: foo"));
    }
}
