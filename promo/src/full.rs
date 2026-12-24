//! The full tour: every main feature, Chrome first, then the phone.
//!
//! 74.4 s at 1920×1080, cut to a 100 BPM bed (one beat = 0.6 s). All product
//! pictures are recordings of the shipped extension and the shipped iOS app;
//! only titles, cursor, taps and pen marks are drawn here.

use std::sync::Arc;

use fframes::usvgr::PreloadedImageData;
use fframes::{
    AudioMap, AudioTimestamp::*, AudioTrack, Clip, Color, Duration, FFramesContext, Frame, Overlap,
    Scene, Scenes, Svgr, Video, media::ImageData, svgr,
};
use fframes::FFramesSyncedVideoFrame;

use super::{
    BODY, BODY_B, CARD, DISPLAY, DISPLAY_B, HEIGHT, INK, INK_SOFT, PAPER, RED, RiffechoPromoMedia,
    WIDTH, YELLOW, brand_icon, smooth,
};

const NAVY: &str = "#23477A";
const SUN: &str = "#F6CF57";
const NIGHT: &str = "#1D1B26";

/// Scene starts in seconds. Every one sits on a beat.
pub const CUES: [f32; 15] = [
    0.0, 9.6, 16.8, 24.0, 31.2, 36.0, 40.8, 45.6, 49.2, 52.8, 55.2, 58.8, 62.4, 67.2, 74.4,
];
/// Each scene starts this much before its cue, over the end of the last one.
const OV: f32 = 0.4;

type Href = Arc<PreloadedImageData>;
type R4 = [f32; 4];

/// Extension recordings are 1280×800 CSS px; phone recordings use the 721×1568
/// tap space of the simulator, so marks can be used as they were logged.
const WEB: [f32; 2] = [1280.0, 800.0];
const APP: [f32; 2] = [721.0, 1568.0];

// ---------------------------------------------------------------- motion

/// Fast start, soft landing.
fn out(t: f32, start: f32, dur: f32) -> f32 {
    let x = ((t - start) / dur).clamp(0.0, 1.0);
    1.0 - (1.0 - x).powi(4)
}

/// Camera move: slow in, slow out.
fn cam(t: f32, start: f32, dur: f32) -> f32 {
    let x = ((t - start) / dur).clamp(0.0, 1.0);
    x * x * x * (x * (x * 6.0 - 15.0) + 10.0)
}

/// Lands a little past the target and comes back.
fn pop(t: f32, start: f32, dur: f32) -> f32 {
    let x = ((t - start) / dur).clamp(0.0, 1.0);
    if x <= 0.0 {
        return 0.0;
    }
    let c = 1.5;
    let y = x - 1.0;
    1.0 + (c + 1.0) * y * y * y + c * y * y
}

fn mix(a: f32, b: f32, k: f32) -> f32 {
    a + (b - a) * k
}

fn mix4(a: R4, b: R4, k: f32) -> R4 {
    [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k)]
}

/// Where a point of the recording lands on screen.
fn at(crop: R4, dst: R4, x: f32, y: f32) -> (f32, f32) {
    let s = dst[2] / crop[2];
    (dst[0] + (x - crop[0]) * s, dst[1] + (y - crop[1]) * s)
}

/// The clip on this frame; after its end the last picture stays, because the
/// recorder writes nothing while the screen does not change.
fn hold<'a>(clip: &Clip<'a>, frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Option<ImageData<'a>> {
    clip.image(frame, ctx).or_else(|| {
        let last = clip.source.end - 0.05;
        Some(frame.video_frame_at(ctx, clip.video, last, None)?.into_image())
    })
}

// ---------------------------------------------------------------- pieces

fn fill<'a>(color: &'a str) -> Svgr<'a> {
    svgr!(<rect width="1920" height="1080" fill={color} />)
}

fn paper<'a>() -> Svgr<'a> {
    let mut d = String::new();
    for i in 0..23 {
        d.push_str(&format!("M0 {} H1920 ", 36 + i * 47));
    }
    svgr!(
        <g>
            <rect width="1920" height="1080" fill={PAPER} />
            <path d={d} stroke="#2F5D8A" stroke-opacity="0.10" stroke-width="1.5" />
            <path d="M56 0 V1080" stroke={RED} stroke-opacity="0.30" stroke-width="2.5" />
        </g>
    )
}

/// A part of a picture (`crop`, in its own units) shown in `dst`.
fn view<'a>(href: Href, size: [f32; 2], crop: R4, dst: R4, r: f32, id: &'static str) -> Svgr<'a> {
    let s = dst[2] / crop[2];
    svgr!(
        <g>
            <defs>
                <clipPath id={id}>
                    <rect x={dst[0]} y={dst[1]} width={dst[2]} height={dst[3]} rx={r} />
                </clipPath>
            </defs>
            <rect x={dst[0] + 14.0} y={dst[1] + 18.0} width={dst[2]} height={dst[3]} rx={r} fill="#000000" opacity="0.18" />
            <g clip-path={format!("url(#{id})")}>
                <rect x={dst[0]} y={dst[1]} width={dst[2]} height={dst[3]} fill={CARD} />
                <image
                    href={href}
                    x={dst[0] - crop[0] * s}
                    y={dst[1] - crop[1] * s}
                    width={size[0] * s}
                    height={size[1] * s}
                    preserveAspectRatio="none"
                />
            </g>
            <rect x={dst[0]} y={dst[1]} width={dst[2]} height={dst[3]} rx={r} fill="none" stroke={INK} stroke-width="4" />
        </g>
    )
}

/// The phone: `x`, `y`, `w` are its screen, the bezel sits around it.
fn phone<'a>(href: Href, x: f32, y: f32, w: f32, id: &'static str) -> Svgr<'a> {
    let h = w * APP[1] / APP[0];
    let b = w * 0.032;
    let r = w * 0.125;
    svgr!(
        <g>
            <rect x={x - b + 18.0} y={y - b + 24.0} width={w + b * 2.0} height={h + b * 2.0} rx={r + b} fill="#000000" opacity="0.20" />
            <rect x={x + w + b - 2.0} y={y + h * 0.22} width={b * 0.5} height={h * 0.11} rx="4" fill="#0F0E0C" />
            <rect x={x - b} y={y - b} width={w + b * 2.0} height={h + b * 2.0} rx={r + b} fill="#0F0E0C" />
            <defs>
                <clipPath id={id}>
                    <rect x={x} y={y} width={w} height={h} rx={r} />
                </clipPath>
            </defs>
            <image href={href} x={x} y={y} width={w} height={h} preserveAspectRatio="none" clip-path={format!("url(#{id})")} />
        </g>
    )
}

/// One display line that slides up into place. `k` is 0..1.
fn head<'a>(x: f32, y: f32, size: f32, color: &'a str, k: f32, text: &'a str) -> Svgr<'a> {
    svgr!(
        <text
            x={x}
            y={y + (1.0 - k) * size * 0.75}
            opacity={k}
            font-family={DISPLAY}
            font-weight={DISPLAY_B}
            font-size={size}
            letter-spacing={-size * 0.012}
            fill={color}
        >
            {text}
        </text>
    )
}

fn head_mid<'a>(y: f32, size: f32, color: &'a str, k: f32, text: &'a str) -> Svgr<'a> {
    svgr!(
        <text
            x="960"
            y={y + (1.0 - k) * size * 0.75}
            opacity={k}
            text-anchor="middle"
            font-family={DISPLAY}
            font-weight={DISPLAY_B}
            font-size={size}
            letter-spacing={-size * 0.012}
            fill={color}
        >
            {text}
        </text>
    )
}

fn body<'a>(x: f32, y: f32, size: f32, color: &'a str, k: f32, text: &'a str) -> Svgr<'a> {
    svgr!(
        <text x={x} y={y + (1.0 - k) * 24.0} opacity={k} font-family={BODY} font-weight={BODY_B} font-size={size} fill={color}>
            {text}
        </text>
    )
}

/// Highlighter stroke, drawn left to right.
fn marker<'a>(x: f32, y: f32, w: f32, h: f32, k: f32, color: &'a str) -> Svgr<'a> {
    svgr!(
        <rect x={x} y={y} width={(w * k).max(0.5)} height={h} rx="7" fill={color} transform={format!("rotate(-0.8 {x} {y})")} />
    )
}

/// Ring of a click or a tap, `age` seconds after it.
fn ring<'a>(x: f32, y: f32, age: f32, size: f32) -> Svgr<'a> {
    if !(0.0..0.5).contains(&age) {
        return Svgr::empty();
    }
    let k = out(age, 0.0, 0.5);
    svgr!(
        <g>
            <circle cx={x} cy={y} r={size * (0.35 + 0.65 * k)} fill={RED} opacity={(1.0 - k) * 0.35} />
            <circle cx={x} cy={y} r={size * (0.35 + 0.65 * k)} fill="none" stroke={RED} stroke-width="7" opacity={1.0 - k} />
        </g>
    )
}

fn cursor<'a>(x: f32, y: f32, press: f32) -> Svgr<'a> {
    let s = 2.7 - 0.45 * press;
    svgr!(
        <path
            d="M0 0 L0 17 L4.4 13.2 L7.4 20 L10.4 18.7 L7.5 12 L13 11.6 Z"
            transform={format!("translate({x} {y}) scale({s})")}
            fill={INK}
            stroke="#FFFFFF"
            stroke-width="1.6"
            stroke-linejoin="round"
        />
    )
}

/// Press amount around the click moment.
fn press(t: f32, click: f32) -> f32 {
    (1.0 - ((t - click).abs() / 0.12)).clamp(0.0, 1.0)
}

/// The new scene is uncovered by a slanted edge that runs from `left` to right
/// (or the other way).
fn wipe<'a>(k: f32, left: bool, id: &'static str, content: Svgr<'a>) -> Svgr<'a> {
    if k >= 1.0 {
        return content;
    }
    let edge = -260.0 + 2440.0 * k;
    let d = if left {
        format!("M-400 0 H{} L{} 1080 H-400 Z", edge + 260.0, edge)
    } else {
        format!("M2320 0 H{} L{} 1080 H2320 Z", 1920.0 - edge, 1920.0 - edge - 260.0)
    };
    svgr!(
        <g>
            <defs><clipPath id={id}><path d={d} /></clipPath></defs>
            <g clip-path={format!("url(#{id})")}>{content}</g>
        </g>
    )
}

/// The new scene comes up like a page.
fn page<'a>(k: f32, id: &'static str, content: Svgr<'a>) -> Svgr<'a> {
    if k >= 1.0 {
        return content;
    }
    let y = 1080.0 * (1.0 - k);
    svgr!(
        <g>
            <defs><clipPath id={id}><rect x="0" y={y} width="1920" height="1090" /></clipPath></defs>
            <g clip-path={format!("url(#{id})")}>{content}</g>
        </g>
    )
}

/// The new scene opens from a point.
fn iris<'a>(k: f32, x: f32, y: f32, id: &'static str, content: Svgr<'a>) -> Svgr<'a> {
    if k >= 1.0 {
        return content;
    }
    svgr!(
        <g>
            <defs><clipPath id={id}><circle cx={x} cy={y} r={(2250.0 * k).max(1.0)} /></clipPath></defs>
            <g clip-path={format!("url(#{id})")}>{content}</g>
        </g>
    )
}

macro_rules! shot {
    ($name:ident, $i:expr) => {
        fn duration(&self) -> Duration<'_> {
            Duration::Seconds(CUES[$i + 1] - CUES[$i])
        }
        fn overlap(&self) -> Overlap {
            if $i == 0 { Overlap::None } else { Overlap::Previous(OV) }
        }
        fn name(&self) -> &'static str {
            stringify!($name)
        }
    };
}

// ---------------------------------------------------------------- 1. hook, Xem

#[derive(Debug)]
struct Open<'a> {
    xem: Clip<'a>,
}

const PANEL_LIST: R4 = [906.0, 232.0, 372.0, 418.0];
const PANEL_DST: R4 = [900.0, 60.0, 855.0, 960.0];

impl Scene for Open<'_> {
    shot!(Open, 0);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let Some(img) = hold(&self.xem, &frame, ctx) else { return Svgr::empty() };

        let a = cam(t, 3.7, 1.0);
        let b = cam(t, 6.9, 0.9);
        let full = [0.0, 0.0, 1280.0, 800.0];
        let float = (t * 0.9).sin() * 7.0;
        let start = [886.0 - t * 6.0, 210.0 + float, 1040.0, 650.0];
        let wide = [240.0, 152.0, 1440.0, 900.0];
        let dst = mix4(mix4(start, wide, a), PANEL_DST, b);
        let crop = mix4(full, PANEL_LIST, b);
        let rot = -4.5 * (1.0 - a);
        let gone = out(t, 3.7, 0.45);
        let hl = out(t, 0.55, 0.7);
        let title = out(t, 4.5, 0.6) * (1.0 - out(t, 6.8, 0.35));

        svgr!(
            <g>
                {paper()}
                <g transform={format!("translate({} 0)", -900.0 * gone)}>
                    {head(110.0, 420.0, 92.0, INK, 1.0, "Học tiếng Anh")}
                    {marker(102.0, 462.0, 676.0, 88.0, hl, YELLOW)}
                    {head(110.0, 540.0, 92.0, INK, out(t, 0.1, 0.6), "ngay trên video")}
                    {head(110.0, 660.0, 92.0, INK, out(t, 0.3, 0.6), "bạn đang xem.")}
                </g>
                {head_mid(108.0, 66.0, INK, title, "Phụ đề Anh – Việt chạy theo từng câu.")}
                <g transform={format!("rotate({rot} 1370 540)")}>
                    {view(img.href(), WEB, crop, dst, mix(14.0, 22.0, b), "v_open")}
                </g>
                {head(110.0, 480.0, 100.0, INK, out(t, 7.4, 0.55), "Bấm câu nào,")}
                {head(110.0, 600.0, 100.0, INK, out(t, 7.6, 0.55), "nghe câu đó.")}
            </g>
        )
    }
}

// ---------------------------------------------------------------- 2. Luyện

#[derive(Debug)]
struct Luyen<'a> {
    say: Clip<'a>,
    check: Clip<'a>,
}

impl Scene for Luyen<'_> {
    shot!(Luyen, 1);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 3.5 { &self.say } else { &self.check };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };

        let card = [912.0, 486.0, 364.0, 312.0];
        let done = [912.0, 392.0, 364.0, 312.0];
        let diff = [913.0, 535.0, 362.0, 122.0];
        let near = [880.0, 128.0, 960.0, 822.9];
        let wide = [160.0, 350.0, 1600.0, 539.2];
        let a = cam(t, -0.2, 0.9);
        let b = cam(t, 4.2, 0.5);
        let c = cam(t, 5.0, 0.7);
        let (kx, ky) = at(card, near, 1183.0, 740.0);
        let crop = mix4(mix4(mix4(PANEL_LIST, card, a), done, b), diff, c);
        let dst = mix4(mix4(PANEL_DST, near, a), wide, c);
        let left = out(t, 4.9, 0.4);

        // The word that is being shown is bright, the others wait.
        let on = |from: f32, to: f32| 0.28 + 0.72 * smooth((t - from) / 0.25) * (1.0 - smooth((t - to) / 0.25));
        let bars: Vec<Svgr> = (0..26)
            .map(|i| {
                let f = i as f32;
                let talk = smooth((t - 1.0) / 0.3) * (1.0 - smooth((t - 3.3) / 0.3));
                let h = 10.0 + 96.0 * talk * ((t * 9.0 + f * 0.9).sin() * (t * 5.3 + f * 1.7).cos()).abs();
                svgr!(<rect x={114.0 + f * 24.0} y={850.0 - h / 2.0} width="12" height={h} rx="6" fill={SUN} />)
            })
            .collect();
        let (tx, ty) = at(crop, dst, 1223.0, 580.0);
        let (mx, my) = at(crop, dst, 1231.0, 606.0);
        let pen = |k: f32| 460.0 * (1.0 - k);

        wipe(out(t, -OV, 0.55), true, "w_luyen", svgr!(
            <g>
                {fill(NAVY)}
                <g transform={format!("translate({} 0)", -900.0 * left)}>
                    <g opacity={on(0.0, 1.1)}>{head(110.0, 330.0, 132.0, CARD, 1.0, "Nghe.")}</g>
                    <g opacity={on(1.1, 3.6)}>{head(110.0, 500.0, 132.0, CARD, 1.0, "Nói lại.")}</g>
                    <g opacity={on(3.6, 9.0)}>{head(110.0, 670.0, 132.0, CARD, 1.0, "So từng từ.")}</g>
                    {bars}
                </g>
                {head_mid(210.0, 92.0, CARD, out(t, 5.2, 0.55), "Sót từ nào, thấy ngay từ đó.")}
                {view(img.href(), WEB, crop, dst, 24.0, "v_luyen")}
                {ring(kx, ky, t - 4.12, 90.0)}
                <g opacity={smooth((t - 3.5) / 0.15) * (1.0 - smooth((t - 4.3) / 0.15))}>
                    {cursor(mix(kx + 240.0, kx, out(t, 3.5, 0.55)), mix(ky + 200.0, ky, out(t, 3.5, 0.55)), press(t, 4.12))}
                </g>
                <g fill="none" stroke={RED} stroke-width="9" stroke-linecap="round">
                    <ellipse cx={tx} cy={ty} rx="70" ry="50" stroke-dasharray="460" stroke-dashoffset={pen(out(t, 5.7, 0.4))} opacity={smooth((t - 5.65) / 0.1)} />
                    <ellipse cx={mx} cy={my} rx="66" ry="50" stroke-dasharray="460" stroke-dashoffset={pen(out(t, 6.0, 0.4))} opacity={smooth((t - 5.95) / 0.1)} />
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 3. Nghe chép

#[derive(Debug)]
struct Chep<'a> {
    typing: Clip<'a>,
    result: Clip<'a>,
}

impl Scene for Chep<'_> {
    shot!(Chep, 2);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 3.6 { &self.typing } else { &self.result };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };

        // The title is typed on the same clock as the answer below it.
        let text = "Nghe một lần, gõ lại cả câu.";
        let n = text.chars().count();
        let shown = ((t * 14.0).max(0.0) as usize).min(n);
        let typed: String = text.chars().take(shown).collect();
        let caret = if shown < n || (t * 2.0) as i32 % 2 == 0 { "|" } else { "" };

        let input = [912.0, 624.0, 364.0, 137.0];
        let diff = [912.0, 541.0, 364.0, 137.0];
        let fight = [912.0, 280.5, 364.0, 137.0];
        let b = cam(t, 3.8, 0.4);
        let c = cam(t, 5.5, 0.6);
        let crop = mix4(mix4(input, diff, b), fight, c);
        let dst = [110.0, 330.0, 1700.0, 639.8];
        let up = 1.0 - out(t, -0.1, 0.6);
        let (cx, cy) = at(crop, dst, 1212.0, 744.0);

        page(out(t, -OV, 0.5), "w_chep", svgr!(
            <g>
                {fill(SUN)}
                <text x="110" y="216" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="112" letter-spacing="-1.4" fill={INK}>
                    {format!("{typed}{caret}")}
                </text>
                <g transform={format!("translate(0 {})", up * 240.0)}>
                    {view(img.href(), WEB, crop, dst, 24.0, "v_chep")}
                </g>
                {ring(cx, cy, t - 3.68, 90.0)}
                <g opacity={smooth((t - 3.0) / 0.2) * (1.0 - smooth((t - 3.8) / 0.12))}>
                    {cursor(mix(cx + 260.0, cx, out(t, 3.0, 0.55)), mix(cy + 220.0, cy, out(t, 3.0, 0.55)), press(t, 3.68))}
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 4. Tây Du Ký

#[derive(Debug)]
struct Game<'a> {
    media: &'a RiffechoPromoMedia,
    hit: Clip<'a>,
    down: Clip<'a>,
}

impl Scene for Game<'_> {
    shot!(Game, 3);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 2.4 { &self.hit } else { &self.down };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };

        let shake = if (0.6..1.2).contains(&t) {
            let k = 1.0 - (t - 0.6) / 0.6;
            ((t * 71.0).sin() * 20.0 * k, (t * 93.0).cos() * 13.0 * k)
        } else {
            (0.0, 0.0)
        };

        let m = self.media;
        let cards = [
            m.f_ngo_4_png.href(), m.f_ngo_2_png.href(), m.f_ngo_1_png.href(), m.f_ngo_6_png.href(), m.f_ngo_9_png.href(),
        ];

        let content = if t < 2.4 {
            let z = 1.0 + 0.05 * out(t, 0.55, 0.3);
            svgr!(
                <g>
                    {fill(NIGHT)}
                    {head(110.0, 226.0, 104.0, CARD, out(t, -0.1, 0.5), "Mỗi câu đúng là một đòn.")}
                    <g transform={format!("translate({} {}) translate(960 660) scale({z}) translate(-960 -660)", shake.0, shake.1)}>
                        {view(img.href(), WEB, [912.0, 369.5, 364.0, 128.0], [110.0, 350.0, 1700.0, 597.8], 24.0, "v_hit")}
                    </g>
                </g>
            )
        } else {
            let u = t - 2.4;
            let k = pop(u, 0.0, 0.5);
            let count = (243.0 * out(u, 0.5, 1.4)).round() as i32;
            let fan: Vec<Svgr> = cards
                .into_iter()
                .enumerate()
                .map(|(i, href)| {
                    let f = i as f32 - 2.0;
                    let p = pop(u, 1.1 + i as f32 * 0.12, 0.5);
                    let x = 560.0 + f * 186.0 * p;
                    let y = 1240.0 - 400.0 * p + f * f * 14.0;
                    svgr!(
                        <g transform={format!("translate({x} {y}) rotate({})", f * 7.0 * p)}>
                            <rect x="-124" y="-132" width="258" height="280" rx="12" fill="#000000" opacity="0.35" />
                            <image href={href} x="-129" y="-140" width="258" height="280" preserveAspectRatio="none" />
                        </g>
                    )
                })
                .collect();
            svgr!(
                <g>
                    {fill(NIGHT)}
                    <g transform={format!("translate(1480 600) rotate({}) scale({}) translate(-1480 -600)", 3.0 * k, 0.8 + 0.2 * k)}>
                        {view(img.href(), WEB, [905.0, 34.0, 372.0, 588.0], [1130.0, 56.0, 700.0, 1106.0], 26.0, "v_down")}
                    </g>
                    <text x="110" y="330" opacity={smooth((u - 0.45) / 0.25)} font-family={DISPLAY} font-weight={DISPLAY_B} font-size="260" letter-spacing="-6" fill={SUN}>
                        {format!("{count}")}
                    </text>
                    {head(110.0, 440.0, 74.0, CARD, out(u, 0.8, 0.5), "thẻ ngộ để sưu tầm")}
                    {body(112.0, 520.0, 42.0, "#D9D2BF", out(u, 1.1, 0.5), "3 quyển, mỗi quyển 81 kiếp nạn")}
                    {fan}
                </g>
            )
        };
        iris(out(t, -OV, 0.6), 1500.0, 470.0, "w_game", content)
    }
}

// ---------------------------------------------------------------- 5. Mẫu câu

#[derive(Debug)]
struct Mau<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for Mau<'_> {
    shot!(Mau, 4);
    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let m = self.media;
        let cards = [m.f_cau_1_png.href(), m.f_cau_2_png.href(), m.f_cau_3_png.href(), m.f_cau_4_png.href()];
        let (w, h) = (830.0, 301.0);
        let dealt: Vec<Svgr> = cards
            .into_iter()
            .enumerate()
            .rev()
            .map(|(i, href)| {
                let k = pop(t, 0.6 + i as f32 * 0.3, 0.6);
                let tx = 110.0 + (i % 2) as f32 * 870.0;
                let ty = 386.0 + (i / 2) as f32 * 330.0;
                let sx = 545.0 + i as f32 * 8.0;
                let sy = 560.0 - i as f32 * 10.0 + (1.0 - out(t, -0.1, 0.6)) * 700.0;
                let x = mix(sx, tx, k);
                let y = mix(sy, ty, k);
                let r = (1.0 - k) * (i as f32 * 3.5 - 5.0);
                svgr!(
                    <g transform={format!("translate({x} {y}) rotate({r} {} {})", w / 2.0, h / 2.0)}>
                        <rect x="10" y="14" width={w} height={h} rx="12" fill="#000000" opacity="0.15" />
                        <image href={href} width={w} height={h} preserveAspectRatio="none" />
                    </g>
                )
            })
            .collect();
        wipe(out(t, -OV, 0.55), false, "w_mau", svgr!(
            <g>
                {paper()}
                {marker(104.0, 196.0, 670.0, 96.0, out(t, 0.7, 0.6), YELLOW)}
                {head(110.0, 156.0, 100.0, INK, out(t, -0.1, 0.55), "Câu hay trong video")}
                {head(110.0, 276.0, 100.0, INK, out(t, 0.1, 0.55), "thành bài học.")}
                <g opacity={out(t, 2.2, 0.5)}>
                    <rect x="1250" y="196" width="560" height="84" rx="42" fill={INK} />
                    <text x="1530" y="250" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="34" fill={CARD}>"AI soạn bằng key của bạn"</text>
                </g>
                {dealt}
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 6. Tra từ

#[derive(Debug)]
struct Tra<'a> {
    line: Clip<'a>,
    card: Clip<'a>,
}

impl Scene for Tra<'_> {
    shot!(Tra, 5);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let Some(line) = hold(&self.line, &frame, ctx) else { return Svgr::empty() };
        let crop = [30.0, 572.0, 846.0, 58.0];
        let slide = (1.0 - out(t, -0.1, 0.6)) * 300.0;
        let dst = [110.0, 850.0 + slide, 1700.0, 116.5];
        let (wx, wy) = at(crop, dst, 648.0, 588.0);
        let k = pop(t, 1.35, 0.45);
        let card = if t > 1.3 {
            hold(&self.card, &frame, ctx).map(|img| {
                svgr!(
                    <g transform={format!("translate({wx} 820) scale({k}) translate({} -820)", -wx)} opacity={smooth((t - 1.35) / 0.12)}>
                        {view(img.href(), WEB, [593.5, 243.5, 318.0, 326.0], [1090.0, 84.0, 716.0, 734.0], 10.0, "v_card")}
                    </g>
                )
            })
        } else {
            None
        };
        page(out(t, -OV, 0.5), "w_tra", svgr!(
            <g>
                {fill(NAVY)}
                {head(110.0, 400.0, 118.0, CARD, out(t, -0.1, 0.55), "Gặp từ lạ?")}
                {head(110.0, 540.0, 118.0, SUN, out(t, 0.35, 0.55), "Nhấp đúp.")}
                {view(line.href(), WEB, crop, dst, 18.0, "v_line")}
                {card}
                {ring(wx, wy, t - 0.95, 100.0)}
                {ring(wx, wy, t - 1.1, 100.0)}
                <g opacity={1.0 - smooth((t - 1.7) / 0.2)}>
                    {cursor(mix(620.0, wx, cam(t, 0.1, 0.8)), mix(1010.0, wy, cam(t, 0.1, 0.8)), press(t, 0.95).max(press(t, 1.12)))}
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 7. Hỏi AI

#[derive(Debug)]
struct Hoi<'a> {
    chat: Clip<'a>,
}

const CHAT_DST: R4 = [950.0, 80.0, 850.0, 918.0];

impl Scene for Hoi<'_> {
    shot!(Hoi, 6);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let Some(img) = hold(&self.chat, &frame, ctx) else { return Svgr::empty() };
        let up = (1.0 - out(t, -0.15, 0.6)) * 500.0;
        let push = cam(t, 1.4, 2.6);
        let crop = mix4([918.0, 276.0, 350.0, 378.0], [924.0, 284.0, 318.0, 343.4], push);
        wipe(out(t, -OV, 0.55), true, "w_hoi", svgr!(
            <g>
                {fill(SUN)}
                {head(110.0, 440.0, 118.0, INK, out(t, -0.1, 0.55), "Chưa hiểu?")}
                {head(110.0, 580.0, 118.0, INK, out(t, 0.25, 0.55), "Hỏi AI luôn.")}
                {body(114.0, 670.0, 42.0, INK, out(t, 0.9, 0.5), "Gõ /btw ngay trong panel")}
                <g transform={format!("translate(0 {up})")}>
                    {view(img.href(), WEB, crop, CHAT_DST, 24.0, "v_hoi")}
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 8. the phone

#[derive(Debug)]
struct Phone<'a> {
    xem: Clip<'a>,
}

impl Scene for Phone<'_> {
    shot!(Phone, 7);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let Some(img) = hold(&self.xem, &frame, ctx) else { return Svgr::empty() };
        // The chat panel shrinks into a phone, then the camera goes in.
        let a = pop(t, -0.35, 0.75);
        let b = cam(t, 1.5, 0.9);
        let w = mix(mix(850.0, 436.0, a), 760.0, b);
        let x = mix(mix(950.0, 1180.0, a), 1010.0, b);
        let y = mix(mix(-300.0, 66.0, a), -40.0, b);
        let r = -7.0 * (1.0 - a) + 3.0 * (1.0 - b);
        wipe(out(t, -OV, 0.45), false, "w_phone", svgr!(
            <g>
                {paper()}
                {head(110.0, 480.0, 118.0, INK, out(t, 0.0, 0.55), "Rời máy tính,")}
                {marker(104.0, 526.0, 830.0, 108.0, out(t, 0.8, 0.6), YELLOW)}
                {head(110.0, 620.0, 118.0, INK, out(t, 0.2, 0.55), "mở điện thoại.")}
                <g transform={format!("rotate({r} 1400 540)")}>
                    {phone(img.href(), x, y, w, "p_phone")}
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 9. search, queue

#[derive(Debug)]
struct Tim<'a> {
    search: Clip<'a>,
    queue: Clip<'a>,
}

impl Scene for Tim<'_> {
    shot!(Tim, 8);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 1.4 { &self.search } else { &self.queue };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };
        let w = 700.0;
        let x = 130.0;
        let y = mix(60.0 + (1.0 - out(t, -0.2, 0.7)) * 900.0, -430.0, cam(t, 0.9, 1.0));
        let s = w / APP[0];
        let tap = |px: f32, py: f32| (x + px * s, y + py * s);
        let (ax, ay) = tap(643.0, 786.0);
        let (bx, by) = tap(643.0, 930.0);
        let (px, py) = tap(579.0, 537.0);
        page(out(t, -OV, 0.5), "w_tim", svgr!(
            <g>
                {fill(NAVY)}
                {phone(img.href(), x, y, w, "p_tim")}
                {ring(ax, ay, t - 1.81, 74.0)}
                {ring(bx, by, t - 1.91, 74.0)}
                {ring(px, py, t - 2.66, 74.0)}
                {head(960.0, 400.0, 96.0, CARD, out(t, 0.0, 0.55), "Tìm video, kênh,")}
                {head(960.0, 512.0, 96.0, CARD, out(t, 0.15, 0.55), "playlist.")}
                {head(960.0, 690.0, 96.0, SUN, out(t, 1.75, 0.55), "Xếp hàng chờ.")}
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 10. night

#[derive(Debug)]
struct Dem<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for Dem<'_> {
    shot!(Dem, 9);
    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let k = out(t, -0.2, 0.8);
        let stars: Vec<Svgr> = (0..26)
            .map(|i| {
                let f = i as f32;
                let x = ((f * 12.9898).sin() * 43758.547).fract().abs() * 1880.0 + 20.0;
                let y = ((f * 78.233).sin() * 24634.635).fract().abs() * 1000.0 + 30.0;
                let o = 0.25 + 0.35 * (t * 2.2 + f * 1.3).sin().abs();
                svgr!(<circle cx={x} cy={y} r={2.0 + (f % 3.0)} fill={CARD} opacity={o} />)
            })
            .collect();
        iris(out(t, -OV, 0.6), 340.0, 220.0, "w_dem", svgr!(
            <g>
                {fill(NIGHT)}
                {stars}
                <g transform={format!("translate(0 {})", (1.0 - k) * 120.0)}>
                    <path d="M396 118 A118 118 0 1 0 442 330 A96 96 0 0 1 396 118 Z" fill={SUN} transform="rotate(-8 340 220)" />
                </g>
                {head(110.0, 560.0, 126.0, CARD, out(t, 0.0, 0.5), "Phát nền.")}
                {head(110.0, 710.0, 126.0, CARD, out(t, 0.5, 0.5), "Hẹn giờ tắt.")}
                <g transform={format!("rotate({} 1430 540)", 4.0 - 1.5 * t.max(0.0) / 2.4)}>
                    {phone(self.media.f_timer_png.href(), 1070.0, mix(900.0, -520.0, k), 700.0, "p_dem")}
                </g>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 11. 18/18

#[derive(Debug)]
struct Lai<'a> {
    typing: Clip<'a>,
    result: Clip<'a>,
}

impl Scene for Lai<'_> {
    shot!(Lai, 10);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 1.0 { &self.typing } else { &self.result };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };
        let ok = t >= 1.35;
        let z = if ok { 1.0 + 0.22 * (1.0 - out(t, 1.35, 0.4)) } else { 1.0 };
        let y = -590.0 + (1.0 - out(t, -0.25, 0.7)) * 1500.0;
        wipe(out(t, -OV, 0.5), false, "w_lai", svgr!(
            <g>
                {fill(SUN)}
                {phone(img.href(), 1040.0, y, 760.0, "p_lai")}
                {head(110.0, 380.0, 104.0, INK, out(t, 0.0, 0.5), "Chép lại lần nữa:")}
                <g transform={format!("translate(110 640) scale({z}) translate(-110 -640)")}>
                    <text x="110" y="640" opacity={out(t, 0.2, 0.4)} font-family={DISPLAY} font-weight={DISPLAY_B} font-size="270" letter-spacing="-6" fill={if ok { NAVY } else { RED }}>
                        {if ok { "18/18" } else { "16/18" }}
                    </text>
                </g>
                {body(116.0, 800.0, 46.0, INK, out(t, 1.6, 0.5), "Đúng trọn câu, nhận thẻ Cực phẩm")}
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 12. reader

#[derive(Debug)]
struct Doc<'a> {
    scroll: Clip<'a>,
    translate: Clip<'a>,
}

impl Scene for Doc<'_> {
    shot!(Doc, 11);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let clip = if t < 0.9 { &self.scroll } else { &self.translate };
        let Some(img) = hold(clip, &frame, ctx) else { return Svgr::empty() };
        let w = 780.0;
        let x = 120.0;
        let y = mix(50.0, -640.0, cam(t, 0.35, 0.8)) + (1.0 - out(t, -0.25, 0.7)) * 900.0;
        let s = w / APP[0];
        page(out(t, -OV, 0.5), "w_doc", svgr!(
            <g>
                {paper()}
                {phone(img.href(), x, y, w, "p_doc")}
                {ring(x + 54.0 * s, y + 983.0 * s, t - 1.28, 80.0)}
                {head(1000.0, 480.0, 112.0, INK, out(t, 0.0, 0.55), "Đọc báo Anh,")}
                {marker(994.0, 524.0, 800.0, 102.0, out(t, 2.15, 0.6), YELLOW)}
                {head(1000.0, 612.0, 112.0, INK, out(t, 0.2, 0.55), "dịch từng đoạn.")}
            </g>
        ))
    }
}

// ---------------------------------------------------------------- 13. skins

#[derive(Debug)]
struct Skins<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for Skins<'_> {
    shot!(Skins, 12);
    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let m = self.media;
        let skins = [
            ("Sổ tay", NAVY, CARD, m.f_skin_notebook_png.href()),
            ("Comic", "#FFD91A", INK, m.f_skin_comic_png.href()),
            ("Phòng thu", "#CF3A22", CARD, m.f_skin_studio_png.href()),
            ("Tạp chí", "#E9E8E4", INK, m.f_skin_editorial_png.href()),
            ("Băng từ", "#A9530A", CARD, m.f_skin_cassette_png.href()),
        ];
        let content = if t < 3.0 {
            // One skin per beat: a new panel drops on top of the last one.
            let i = ((t.max(0.0) / 0.6) as usize).min(4);
            let u = t - i as f32 * 0.6;
            let k = if i == 0 { 1.0 } else { pop(u, 0.0, 0.32) };
            let tilt = [-3.0, 4.0, -2.0, 3.0, -4.0];
            let (name, bg, ink, href) = skins[i].clone();
            let under = (i > 0).then(|| {
                let href = skins[i - 1].3.clone();
                svgr!(
                    <g transform={format!("rotate({} 1330 540)", tilt[i - 1])}>
                        {view(href, [744.0, 1130.0], [0.0, 0.0, 744.0, 1010.0], [970.0, 60.0, 708.0, 961.0], 18.0, "v_skin_u")}
                    </g>
                )
            });
            svgr!(
                <g>
                    {fill(bg)}
                    {under}
                    <text x="110" y="600" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="150" letter-spacing="-2.4" fill={ink}>{name}</text>
                    <g transform={format!("translate(0 {}) rotate({} 1330 540)", (1.0 - k) * -1100.0, tilt[i])}>
                        {view(href, [744.0, 1130.0], [0.0, 0.0, 744.0, 1010.0], [970.0, 60.0, 708.0, 961.0], 18.0, "v_skin")}
                    </g>
                </g>
            )
        } else {
            let u = t - 3.0;
            let k = pop(u, 0.0, 0.6);
            let ids = ["v_f0", "v_f1", "v_f2", "v_f3", "v_f4"];
            let order = [0usize, 4, 1, 3, 2];
            let fan: Vec<Svgr> = order
                .into_iter()
                .map(|i| {
                    let f = i as f32 - 2.0;
                    let href = skins[i].3.clone();
                    svgr!(
                        <g transform={format!("translate({} {}) rotate({})", 960.0 + f * 330.0 * k, 740.0 + f * f * 22.0 * k, f * 5.0 * k)}>
                            {view(href, [744.0, 1130.0], [0.0, 0.0, 744.0, 1010.0], [-210.0, -400.0, 420.0, 570.0], 14.0, ids[i])}
                        </g>
                    )
                })
                .collect();
            svgr!(
                <g>
                    {fill(NAVY)}
                    {fan}
                    {head_mid(190.0, 104.0, CARD, out(u, 0.1, 0.5), "Năm giao diện, chọn một.")}
                </g>
            )
        };
        wipe(out(t, -OV, 0.5), true, "w_skins", content)
    }
}

// ---------------------------------------------------------------- 14. end card

#[derive(Debug)]
struct End<'a> {
    media: &'a RiffechoPromoMedia,
    xem: Clip<'a>,
}

impl Scene for End<'_> {
    shot!(End, 13);
    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds() - OV;
        let side = out(t, -0.1, 0.9);
        let drift = t.max(0.0) * 3.0;
        let web = hold(&self.xem, &frame, ctx).map(|img| {
            svgr!(
                <g transform={format!("translate({} {}) rotate(-7 200 800)", -700.0 * (1.0 - side), -drift)}>
                    {view(img.href(), WEB, [906.0, 0.0, 374.0, 800.0], [-90.0, 330.0, 400.0, 855.0], 18.0, "v_end")}
                </g>
            )
        });
        page(out(t, -OV, 0.5), "w_end", svgr!(
            <g>
                {paper()}
                {web}
                <g transform={format!("translate({} {}) rotate(7 1720 800)", 700.0 * (1.0 - side), -drift)}>
                    {phone(self.media.f_journey_png.href(), 1590.0, 330.0, 390.0, "p_end")}
                </g>
                <g transform={format!("translate(960 190) scale({}) translate(-960 -190)", 0.6 + 0.4 * pop(t, 0.0, 0.6))}>
                    {brand_icon(880.0, 96.0, 160.0)}
                </g>
                {marker(520.0, 372.0, 880.0, 120.0, out(t, 0.6, 0.7), YELLOW)}
                {head_mid(470.0, 172.0, INK, out(t, 0.2, 0.6), "RIFF ECHO!")}
                {head_mid(590.0, 52.0, INK, out(t, 0.7, 0.6), "Học tiếng Anh ngay trên video bạn đang xem.")}
                <g transform={format!("translate(960 712) scale({}) translate(-960 -712)", 0.85 + 0.15 * pop(t, 1.2, 0.5))} opacity={smooth((t - 1.2) / 0.2)}>
                    <rect x="520" y="656" width="880" height="112" rx="56" fill={NAVY} />
                    <text x="960" y="731" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="54" fill={CARD}>"github.com/nam278/riffecho"</text>
                </g>
                <text x="960" y="856" text-anchor="middle" opacity={out(t, 1.8, 0.5)} font-family={BODY} font-weight={BODY_B} font-size="42" fill={INK}>"Miễn phí · Mã nguồn mở · Không cần tài khoản"</text>
                <text x="960" y="924" text-anchor="middle" opacity={out(t, 2.2, 0.5)} font-family={BODY} font-weight={BODY_B} font-size="34" fill={INK_SOFT}>"Tải cho Chrome và Android · iOS tự build từ mã nguồn"</text>
            </g>
        ))
    }
}

// ---------------------------------------------------------------- the film

#[derive(Debug)]
pub struct FullPromo<'a> {
    open: Open<'a>,
    luyen: Luyen<'a>,
    chep: Chep<'a>,
    game: Game<'a>,
    mau: Mau<'a>,
    tra: Tra<'a>,
    hoi: Hoi<'a>,
    phone: Phone<'a>,
    tim: Tim<'a>,
    dem: Dem<'a>,
    lai: Lai<'a>,
    doc: Doc<'a>,
    skins: Skins<'a>,
    end: End<'a>,
}

impl<'a> FullPromo<'a> {
    pub fn new(media: &'a RiffechoPromoMedia) -> Self {
        Self {
            open: Open { xem: Clip::new("xem.mp4", 1.2..11.4) },
            luyen: Luyen {
                say: Clip::new("luyen_ai.mp4", 1.6..9.4).speed(2.0),
                check: Clip::new("luyen_ai.mp4", 11.7..16.0).at(3.5 + OV),
            },
            chep: Chep {
                typing: Clip::new("chep.mp4", 1.6..8.38).speed(1.88),
                result: Clip::new("chep.mp4", 8.36..12.2).at(3.6 + OV),
            },
            game: Game {
                media,
                hit: Clip::new("boss.mp4", 3.2..4.0).speed(0.32),
                down: Clip::new("boss.mp4", 4.6..10.0).at(2.4 + OV),
            },
            mau: Mau { media },
            tra: Tra {
                line: Clip::new("tra.mp4", 0.0..6.5),
                card: Clip::new("tra.mp4", 3.2..6.9).at(1.3 + OV),
            },
            hoi: Hoi { chat: Clip::new("btw.mp4", 2.6..9.0) },
            phone: Phone { xem: Clip::new("m_xem.mp4", 0.0..7.0) },
            tim: Tim {
                search: Clip::new("m_search.mp4", 0.3..2.7).speed(1.3),
                queue: Clip::new("m_search.mp4", 9.0..10.95).at(1.4 + OV).speed(1.15),
            },
            dem: Dem { media },
            lai: Lai {
                typing: Clip::new("m_chep.mp4", 6.4..8.4),
                result: Clip::new("m_chep.mp4", 13.3..14.88).at(1.0 + OV).speed(0.7),
            },
            doc: Doc {
                scroll: Clip::new("m_doc.mp4", 0.2..2.2).speed(1.2),
                translate: Clip::new("m_doc.mp4", 14.2..15.48).at(0.9 + OV),
            },
            skins: Skins { media },
            end: End { media, xem: Clip::new("xem.mp4", 3.0..11.4) },
        }
    }
}

impl Video for FullPromo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::hex(PAPER);

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(CUES[14])
    }

    fn audio(&self) -> AudioMap<'_> {
        let mut tracks = vec![AudioTrack::new("music_full.flac", Second(0.)..Eof)];
        for cue in &CUES[1..14] {
            tracks.push(AudioTrack::new("whoosh.wav", Second(cue - 0.4)..Eof).gain_db(-13.));
        }
        // Clicks, taps and hits sit on the picture they belong to.
        for (name, at, gain) in [
            ("click.wav", CUES[1] + 4.12, -12.0),
            ("click.wav", CUES[2] + 3.68, -12.0),
            ("boom.wav", CUES[3] + 0.6, -13.0),
            ("stamp.wav", CUES[3] + 2.4, -11.0),
            ("click.wav", CUES[5] + 0.95, -12.0),
            ("click.wav", CUES[5] + 1.1, -12.0),
            ("pop.wav", CUES[5] + 1.38, -12.0),
            ("click.wav", CUES[8] + 1.81, -12.0),
            ("click.wav", CUES[8] + 1.91, -12.0),
            ("click.wav", CUES[8] + 2.66, -12.0),
            ("stamp.wav", CUES[10] + 1.35, -12.0),
            ("click.wav", CUES[11] + 1.28, -12.0),
            ("boom.wav", CUES[13], -14.0),
        ] {
            tracks.push(AudioTrack::new(name, Second(at)..Eof).gain_db(gain));
        }
        for i in 0..4 {
            tracks.push(AudioTrack::new("pop.wav", Second(CUES[4] + 0.6 + i as f32 * 0.3)..Eof).gain_db(-15.));
            tracks.push(AudioTrack::new("thud.wav", Second(CUES[12] + 0.6 + i as f32 * 0.6)..Eof).gain_db(-17.));
        }
        AudioMap::from(tracks)
    }

    fn define_scenes(&self) -> Scenes<'_> {
        Scenes::from(vec![
            &self.open as &dyn Scene,
            &self.luyen,
            &self.chep,
            &self.game,
            &self.mau,
            &self.tra,
            &self.hoi,
            &self.phone,
            &self.tim,
            &self.dem,
            &self.lai,
            &self.doc,
            &self.skins,
            &self.end,
        ])
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" width={WIDTH} height={HEIGHT} viewBox="0 0 1920 1080">
                {ctx.render_scenes(&frame)}
            </svg>
        )
    }
}
