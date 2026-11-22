//! Plototyper の変換器: svg2gcode 0.3.4 を 1 関数だけ外に出す。
//!
//! JS からは `convert(svg, options)` を呼ぶ。options はただのオブジェクト:
//! `{ tool_on, tool_off, feedrate, tolerance, dpi, origin: { x, y } }`
//! origin の x / y は数値か未指定（undefined / null）。未指定の軸は svg2gcode の
//! `None`（その軸は原点に寄せない）になる。
//!
//! エラー文言の接頭: `options:` / `tool_on:` / `tool_off:` / `svg:` / `format:`

use g_code::emit::{format_gcode_fmt, FormatOptions};
use g_code::parse::snippet_parser;
use roxmltree::{Document, ParsingOptions};
use svg2gcode::{svg2program, ConversionConfig, ConversionOptions, Machine, SupportedFunctionality};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    /// JS 側の options オブジェクト（型は付けず、getter で読むだけ）
    pub type Options;
    #[wasm_bindgen(method, getter, structural)]
    fn tool_on(this: &Options) -> Option<String>;
    #[wasm_bindgen(method, getter, structural)]
    fn tool_off(this: &Options) -> Option<String>;
    #[wasm_bindgen(method, getter, structural)]
    fn feedrate(this: &Options) -> Option<f64>;
    #[wasm_bindgen(method, getter, structural)]
    fn tolerance(this: &Options) -> Option<f64>;
    #[wasm_bindgen(method, getter, structural)]
    fn dpi(this: &Options) -> Option<f64>;
    #[wasm_bindgen(method, getter, structural)]
    fn origin(this: &Options) -> Option<Origin>;

    pub type Origin;
    #[wasm_bindgen(method, getter, structural)]
    fn x(this: &Origin) -> Option<f64>;
    #[wasm_bindgen(method, getter, structural)]
    fn y(this: &Origin) -> Option<f64>;
}

fn err(prefix: &str, e: impl std::fmt::Display) -> JsError {
    JsError::new(&format!("{prefix}: {e}"))
}

fn number(name: &str, v: Option<f64>) -> Result<f64, JsError> {
    match v {
        Some(n) if n.is_finite() => Ok(n),
        _ => Err(err("options", format!("{name} must be a finite number"))),
    }
}

#[wasm_bindgen]
pub fn convert(svg: &str, options: &Options) -> Result<String, JsError> {
    let tool_on = options.tool_on().unwrap_or_default();
    let tool_off = options.tool_off().unwrap_or_default();
    let feedrate = number("feedrate", options.feedrate())?;
    let tolerance = number("tolerance", options.tolerance())?;
    let dpi = number("dpi", options.dpi())?;
    let origin = match options.origin() {
        Some(o) => [o.x(), o.y()],
        None => [None, None],
    };

    let on = snippet_parser(&tool_on).map_err(|e| err("tool_on", format!("{e:?}")))?;
    let off = snippet_parser(&tool_off).map_err(|e| err("tool_off", format!("{e:?}")))?;
    // CLI と同じく DTD を許す（出力は変わらない。読めない SVG が減るだけ）
    let doc = Document::parse_with_options(
        svg,
        ParsingOptions { allow_dtd: true, ..Default::default() },
    )
    .map_err(|e| err("svg", e))?;

    let config = ConversionConfig {
        tolerance,
        feedrate,
        dpi,
        origin,
        extra_attribute_name: None,
    };
    let machine = Machine::new(
        SupportedFunctionality { circular_interpolation: false },
        Some(on),
        Some(off),
        None,
        None,
    );
    let program = svg2program(&doc, &config, ConversionOptions::default(), machine);

    let mut out = String::new();
    format_gcode_fmt(program.iter(), FormatOptions::default(), &mut out).map_err(|e| err("format", e))?;
    Ok(out)
}
