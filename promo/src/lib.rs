//! RiffEcho promo — a 26 s fframes film.
//!
//! Four scenes on a notebook-paper grid: hook, the drill card, the word diff,
//! then three modes and the end card. Everything is vector except the two
//! cropped YouTube stills in scene 2.
use fframes::{
    AnimateRuntimeInput, AudioMap, Color, Duration, FFramesContext, FontQuery, Frame, Scene, Scenes,
    Svgr, Video,
    animation::{AnimationRuntime, Easing},
    include_media_dir,
};
use std::sync::LazyLock;

include_media_dir!(pub struct RiffechoPromoMedia, "media", stereo);

pub mod full;
pub mod real;

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

const S1: f32 = 4.8;
const S2: f32 = 7.0;
const S3: f32 = 5.4;
const S4: f32 = 9.0;
const TOTAL: f32 = S1 + S2 + S3 + S4;
const END_CARD: f32 = S1 + S2 + S3 + 4.4;

const PAPER: &str = "#F7EFDA";
const PAPER_DEEP: &str = "#EFE3C6";
const CARD: &str = "#FFFDF5";
const INK: &str = "#1B1A17";
const INK_SOFT: &str = "#5B5343";
const BLUE: &str = "#2F5D8A";
const YELLOW: &str = "#F2C94C";
const RED: &str = "#D6422B";

const BODY: &str = "Nunito";
const DISPLAY: &str = "Lora";

const BODY_SB: u16 = 600;
const BODY_B: u16 = 800;
const BODY_BLK: u16 = 900;
const DISPLAY_B: u16 = 700;

static SOFT: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(1.1, &Easing::EaseOut));
static POP: LazyLock<AnimationRuntime> = LazyLock::new(|| {
    AnimationRuntime::new(
        1.6,
        &Easing::Spring {
            mass: 0.9,
            stiffness: 170.0,
            damping: 18.0,
        },
    )
});
static STAMP: LazyLock<AnimationRuntime> = LazyLock::new(|| {
    AnimationRuntime::new(
        1.2,
        &Easing::Spring {
            mass: 1.4,
            stiffness: 190.0,
            damping: 14.0,
        },
    )
});

pub struct RiffechoPromoVideo<'a> {
    pub media: &'a RiffechoPromoMedia,
    hook: HookScene,
    drill: DrillScene<'a>,
    diff: DiffScene,
    finale: FinaleScene,
}

impl<'a> RiffechoPromoVideo<'a> {
    pub fn new(media: &'a RiffechoPromoMedia) -> Self {
        Self {
            media,
            hook: HookScene,
            drill: DrillScene { media },
            diff: DiffScene,
            finale: FinaleScene,
        }
    }
}

impl std::fmt::Debug for RiffechoPromoVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("RiffechoPromoVideo").finish()
    }
}

impl Video for RiffechoPromoVideo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::hex(PAPER);

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(TOTAL)
    }

    fn audio(&self) -> AudioMap<'_> {
        use fframes::{AudioTrack, AudioTimestamp::*};
        AudioMap::from([
            AudioTrack::new("music_drawn.flac", Second(0.)..Eof).gain_db(-3.),
            AudioTrack::new("click.wav", Second(7.9)..Eof).gain_db(-9.),
            AudioTrack::new("stamp.wav", Second(14.8)..Eof).gain_db(-8.),
            AudioTrack::new("pop.wav", Second(21.75)..Eof).gain_db(-9.),
            AudioTrack::new("thud.wav", Second(S1)..Eof).gain_db(-14.),
            AudioTrack::new("thud.wav", Second(S1 + S2)..Eof).gain_db(-14.),
            AudioTrack::new("thud.wav", Second(S1 + S2 + S3)..Eof).gain_db(-14.),
            AudioTrack::new("boom.wav", Second(END_CARD)..Eof).gain_db(-10.),
        ])
    }

    fn define_scenes(&self) -> Scenes<'_> {
        Scenes::from(vec![
            &self.hook as &dyn Scene,
            &self.drill,
            &self.diff,
            &self.finale,
        ])
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let progress = (t / TOTAL * 1728.0).max(0.5);
        let brand_w = text_w(&mut frame, ctx, "RIFF ECHO!", DISPLAY, 32, DISPLAY_B);

        let rules: Vec<Svgr> = (0..34)
            .map(|i| {
                let y = 24 + i * 32;
                fframes::svgr!(
                    <path
                        d={format!("M0 {y} H1920")}
                        stroke={BLUE}
                        stroke-opacity="0.085"
                        stroke-width="1"
                    />
                )
            })
            .collect();

        let scene_no = if t < S1 {
            "01"
        } else if t < S1 + S2 {
            "02"
        } else if t < S1 + S2 + S3 {
            "03"
        } else {
            "04"
        };

        let header = if t < END_CARD {
            fframes::svgr!(
                <g>
                    {brand_icon(96.0, 48.0, 58.0)}
                    <g transform="rotate(-1.2 240 82)">
                        <rect x="166" y="66" width={brand_w + 12.0} height="26" rx="4" fill={YELLOW} fill-opacity="0.9" />
                        <text
                            x="170"
                            y="90"
                            font-family={DISPLAY}
                            font-weight={DISPLAY_B}
                            font-size="32"
                            letter-spacing="-0.6"
                            fill={INK}
                        >
                            "RIFF ECHO!"
                        </text>
                    </g>
                    <text
                        x="1824"
                        y="86"
                        text-anchor="end"
                        font-family={BODY}
                        font-weight={BODY_B}
                        font-size="22"
                        letter-spacing="3"
                        fill={INK_SOFT}
                    >
                        {format!("{scene_no} / 04")}
                    </text>
                </g>
            )
        } else {
            Svgr::default()
        };

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" width={WIDTH} height={HEIGHT} viewBox="0 0 1920 1080">
                <rect width="1920" height="1080" fill={PAPER} />
                {rules}
                <path d="M120 0 V1080" stroke={RED} stroke-opacity="0.28" stroke-width="2" />
                {header}
                {ctx.render_scenes(&frame)}
                <path d="M96 1012 H1824" stroke={INK} stroke-opacity="0.25" stroke-width="2" />
                <rect x="96" y="1011" width={progress} height="4" fill={YELLOW} />
                <text
                    x="96"
                    y="1052"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="17"
                    letter-spacing="2.5"
                    fill={INK_SOFT}
                >
                    "RIFF ECHO — CHROME EXTENSION"
                </text>
                <text
                    x="1824"
                    y="1052"
                    text-anchor="end"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="17"
                    letter-spacing="2.5"
                    fill={INK_SOFT}
                >
                    "HỌC TIẾNG ANH NGAY TRÊN YOUTUBE"
                </text>
            </svg>
        )
    }
}

// ---------------------------------------------------------------- helpers

fn smooth(x: f32) -> f32 {
    let t = x.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn appear(frame: &Frame, start: f32, dur: f32) -> f32 {
    smooth((frame.seconds() - start) / dur)
}

fn text_w<'a>(
    frame: &mut Frame,
    ctx: &FFramesContext<'a, '_>,
    text: &'a str,
    family: &str,
    size: usize,
    weight: u16,
) -> f32 {
    let font = FontQuery {
        family,
        size,
        weight,
        ..Default::default()
    };
    frame
        .text_width(ctx, font, text)
        .map(|w| w as f32)
        .unwrap_or_else(|| text.chars().count() as f32 * size as f32 * 0.55)
}

fn pop_in(frame: &Frame, start: f32, from: f32) -> f32 {
    frame.animate_runtime(AnimateRuntimeInput {
        on_second: start,
        from,
        to: 1.0,
        animation_runtime: &POP,
    })
}

fn rise(frame: &Frame, start: f32) -> f32 {
    frame.animate_runtime(AnimateRuntimeInput {
        on_second: start,
        from: 46.0,
        to: 0.0,
        animation_runtime: &SOFT,
    })
}

fn stamp_in(frame: &Frame, start: f32) -> f32 {
    frame.animate_runtime(AnimateRuntimeInput {
        on_second: start,
        from: 0.0,
        to: 1.0,
        animation_runtime: &STAMP,
    })
}

/// The RiffEcho app icon, rebuilt from `store/assets/source/icon.svg`.
fn brand_icon<'a>(x: f32, y: f32, size: f32) -> Svgr<'a> {
    let s = size / 128.0;
    fframes::svgr!(
        <g transform={format!("translate({x} {y}) scale({s})")}>
            <rect x="4" y="4" width="120" height="120" rx="24" fill={PAPER} stroke={INK} stroke-width="6" />
            <path d="M18 104h92M18 113h64" stroke={BLUE} stroke-width="3" stroke-linecap="round" opacity="0.65" />
            <path
                d="M24 42c0-5 4-9 9-9h50c5 0 9 4 9 9v24c0 5-4 9-9 9H55L36 92V75h-3c-5 0-9-4-9-9Z"
                fill={YELLOW}
                opacity="0.92"
                transform="rotate(-4 58 58)"
            />
            <path
                d="M40 96C40 82 41 58 43 36c9-5 22-4 27 4 5 8 0 18-12 18H43m14 0c8 5 16 20 22 38"
                fill="none"
                stroke={INK}
                stroke-width="12"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
            <g fill="none" stroke={BLUE} stroke-width="8" stroke-linecap="round">
                <path d="M92 78c9-7 12-19 8-29" />
                <path d="M105 86c9-9 12-23 7-34" />
            </g>
            <circle cx="100" cy="99" r="5" fill={RED} />
        </g>
    )
}

fn kicker<'a>(y: f32, label: &'a str) -> Svgr<'a> {
    fframes::svgr!(
        <g>
            <circle cx="100" cy={y - 8.0} r="7" fill={RED} />
            <text
                x="122"
                y={y}
                font-family={BODY}
                font-weight={BODY_B}
                font-size="22"
                letter-spacing="3.5"
                fill={BLUE}
            >
                {label}
            </text>
        </g>
    )
}

/// A highlighter block behind a word, `p` 0..1 sweeps it in.
fn highlight<'a>(x: f32, baseline: f32, width: f32, size: f32, p: f32) -> Svgr<'a> {
    fframes::svgr!(
        <rect
            x={x}
            y={baseline - size * 0.76}
            width={(width * p).max(0.5)}
            height={size * 0.56}
            rx="5"
            fill={YELLOW}
            fill-opacity="0.92"
            transform={format!("rotate(-0.6 {x} {baseline})")}
        />
    )
}

fn pill<'a>(x: f32, y: f32, w: f32, h: f32, fill: &'a str, stroke: &'a str) -> Svgr<'a> {
    fframes::svgr!(
        <rect x={x} y={y} width={w} height={h} rx={h / 2.0} fill={fill} stroke={stroke} stroke-width="2.5" />
    )
}

// ---------------------------------------------------------------- scene 1

#[derive(Debug)]
struct HookScene;

impl Scene for HookScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(S1)
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let fade = 1.0;
        let t = frame.seconds();

        let line1 = "Học tiếng Anh";
        let line2 = "ngay trên video";
        let line3 = "bạn đang xem.";
        let head_size = 126usize;

        let w_hoc = text_w(&mut frame, ctx, "Học ", DISPLAY, head_size, DISPLAY_B);
        let w_tieng = text_w(&mut frame, ctx, "tiếng Anh", DISPLAY, head_size, DISPLAY_B);
        let w_ngay = text_w(&mut frame, ctx, "ngay trên ", DISPLAY, head_size, DISPLAY_B);
        let w_video = text_w(&mut frame, ctx, "video", DISPLAY, head_size, DISPLAY_B);
        let width1 = w_hoc + w_tieng;
        let width2 = w_ngay + w_video;
        let _ = (line1, line2, line3, width1, width2);

        let hl1 = appear(&frame, 1.05, 0.45);
        let hl2 = appear(&frame, 1.45, 0.45);

        let steps = ["Chọn câu", "Nghe mẫu", "Nói lại", "Kiểm tra"];
        let step_pills: Vec<Svgr> = steps
            .iter()
            .enumerate()
            .map(|(i, label)| {
                let p = appear(&frame, 2.15 + i as f32 * 0.16, 0.4);
                let x = 150.0 + i as f32 * 300.0;
                let active = i == 3;
                fframes::svgr!(
                    <g opacity={p} transform={format!("translate(0 {})", (1.0 - p) * 24.0)}>
                        <rect
                            x={x}
                            y="846"
                            width="252"
                            height="62"
                            rx="31"
                            fill={if active { YELLOW } else { CARD }}
                            stroke={INK}
                            stroke-width="2.5"
                        />
                        <circle cx={x + 34.0} cy="877" r="15" fill={INK} />
                        <text
                            x={x + 34.0}
                            y="884"
                            text-anchor="middle"
                            font-family={BODY}
                            font-weight={BODY_BLK}
                            font-size="18"
                            fill={PAPER}
                        >
                            {format!("{}", i + 1)}
                        </text>
                        <text
                            x={x + 62.0}
                            y="885"
                            font-family={BODY}
                            font-weight={BODY_B}
                            font-size="24"
                            fill={INK}
                        >
                            {*label}
                        </text>
                        {if i < 3 {
                            fframes::svgr!(
                                <path
                                    d={format!("M{} 877 h22", x + 260.0)}
                                    stroke={INK_SOFT}
                                    stroke-width="2.5"
                                    stroke-linecap="round"
                                    stroke-dasharray="2 6"
                                />
                            )
                        } else {
                            Svgr::default()
                        }}
                    </g>
                )
            })
            .collect();

        let card_p = appear(&frame, 0.9, 0.6);
        let bob = (t * 1.3).sin() * 4.0;
        let card_y = (1.0 - card_p) * 36.0 + bob;
        let w_not = text_w(&mut frame, ctx, "not ", BODY, 22, BODY_B);
        let w_the = text_w(&mut frame, ctx, "the only difference", BODY, 22, BODY_B);
        let teaser = fframes::svgr!(
            <g opacity={card_p} transform={format!("translate(0 {card_y}) rotate(-2.4 1480 450)")}>
                <rect x="1208" y="312" width="560" height="300" rx="20" fill={INK} opacity="0.10" />
                <rect x="1252" y="318" width="560" height="300" rx="20" fill={PAPER_DEEP} />
                <rect x="1200" y="300" width="560" height="300" rx="20" fill={CARD} stroke={INK} stroke-width="3" />
                <text x="1232" y="342" font-family={BODY} font-weight={BODY_B} font-size="18" letter-spacing="1.6" fill={BLUE}>
                    "CÂU 5 / 49 · 9 GIÂY"
                </text>
                <text x="1232" y="386" font-family={BODY} font-weight={BODY_B} font-size="22" fill={INK}>
                    "What struck me was that IQ was"
                </text>
                <rect x={1232.0 + w_not} y="400" width={w_the} height="26" rx="4" fill={YELLOW} fill-opacity="0.85" />
                <text x="1232" y="418" font-family={BODY} font-weight={BODY_B} font-size="22" fill={INK}>
                    "not the only difference between"
                </text>
                <text x="1232" y="450" font-family={BODY} font-weight={BODY_B} font-size="22" fill={INK}>
                    "my best and my worst students."
                </text>
                <rect x="1232" y="486" width="180" height="42" rx="10" fill={CARD} stroke={INK} stroke-width="2.5" />
                <path d="M1248 500 l14 9 -14 9 z" fill={INK} />
                <text x="1274" y="514" font-family={BODY} font-weight={BODY_B} font-size="18" fill={INK}>
                    "Nghe mẫu"
                </text>
                <rect x="1428" y="486" width="176" height="42" rx="10" fill={BLUE} />
                <rect x="1446" y="498" width="10" height="16" rx="5" fill={CARD} />
                <path d="M1440 510 a11 11 0 0 0 22 0" fill="none" stroke={CARD} stroke-width="2.5" stroke-linecap="round" />
                <text x="1474" y="514" font-family={BODY} font-weight={BODY_B} font-size="18" fill={CARD}>
                    "Ghi âm"
                </text>
                <circle cx="1238" cy="570" r="5" fill={RED} />
                <text x="1254" y="576" font-family={BODY} font-weight={BODY_SB} font-size="16" fill={INK_SOFT}>
                    "Máy nghe chép chữ live khi bạn nói"
                </text>
            </g>
        );

        fframes::svgr!(
            <g opacity={fade}>
                <g opacity={appear(&frame, 0.0, 0.4)}>{kicker(196.0, "CHROME EXTENSION · MIỄN PHÍ")}</g>
                <g transform={format!("translate(0 {})", rise(&frame, 0.15))} opacity={appear(&frame, 0.15, 0.5)}>
                    {highlight(150.0 + w_hoc, 336.0, (w_tieng - 40.0).max(20.0), head_size as f32, hl1)}
                    <text
                        x="150"
                        y="336"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size={head_size}
                        letter-spacing="-3.5"
                        fill={INK}
                    >
                        {line1}
                    </text>
                </g>

                <g transform={format!("translate(0 {})", rise(&frame, 0.35))} opacity={appear(&frame, 0.35, 0.5)}>
                    {highlight(150.0 + w_ngay - 12.0, 478.0, (w_video - 45.0).max(20.0), head_size as f32, hl2)}
                    <text
                        x="150"
                        y="478"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size={head_size}
                        letter-spacing="-3.5"
                        fill={INK}
                    >
                        {line2}
                    </text>
                </g>

                <text
                    x="150"
                    y="620"
                    font-family={DISPLAY}
                    font-weight={DISPLAY_B}
                    font-size={head_size}
                    letter-spacing="-3.5"
                    fill={INK}
                    opacity={appear(&frame, 0.55, 0.5)}
                    transform={format!("translate(0 {})", rise(&frame, 0.55))}
                >
                    {line3}
                </text>

                <text
                    x="152"
                    y="708"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="40"
                    fill={INK_SOFT}
                    opacity={appear(&frame, 1.7, 0.5)}
                    transform={format!("translate(0 {})", rise(&frame, 1.7))}
                >
                    "Panel trong trang, phụ đề song ngữ và tra từ — không rời YouTube."
                </text>

                {teaser}
                {step_pills}
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 2

#[derive(Debug)]
struct DrillScene<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for DrillScene<'_> {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(S2)
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let fade = 1.0;
        let brand_w = text_w(&mut frame, ctx, "RIFF ECHO!", DISPLAY, 27, DISPLAY_B);

        let card_in = |start: f32| -> (f32, f32) {
            (
                appear(&frame, start, 0.42),
                frame.animate_runtime(AnimateRuntimeInput {
                    on_second: start,
                    from: 70.0,
                    to: 0.0,
                    animation_runtime: &SOFT,
                }),
            )
        };

        // -- left: YouTube card
        let (v_op, v_y) = card_in(0.05);
        let video_card = fframes::svgr!(
            <g opacity={v_op} transform={format!("translate(0 {v_y})")}>
                <rect x="104" y="300" width="800" height="644" rx="26" fill={INK} opacity="0.12" />
                <rect x="96" y="292" width="800" height="644" rx="26" fill={CARD} stroke={INK} stroke-width="3" />
                <circle cx="130" cy="324" r="6" fill={RED} />
                <circle cx="152" cy="324" r="6" fill={YELLOW} />
                <circle cx="174" cy="324" r="6" fill={BLUE} />
                <rect x="200" y="308" width="520" height="32" rx="16" fill={PAPER_DEEP} />
                <text x="218" y="331" font-family={BODY} font-weight={BODY_SB} font-size="19" fill={INK_SOFT}>
                    "youtube.com/watch"
                </text>
                <image
                    href={self.media.youtube_frame_png.href()}
                    x="112"
                    y="360"
                    width="768"
                    height="439"
                />
                <rect x="112" y="799" width="768" height="5" fill={RED} />
                <rect x="112" y="799" width="300" height="5" fill={YELLOW} />
                <text x="116" y="856" font-family={BODY} font-weight={BODY_B} font-size="26" fill={INK}>
                    "Grit: The Power of Passion and Perseverance | TED"
                </text>
                <text x="116" y="892" font-family={BODY} font-weight={BODY_SB} font-size="20" fill={INK_SOFT}>
                    "TED · 18M lượt xem · phụ đề EN có sẵn"
                </text>
            </g>
        );

        // -- right: the drill panel
        let (p_op, p_y) = card_in(0.2);
        let recording = t >= 3.1;
        let press = if (3.02..3.22).contains(&t) { 0.955 } else { 1.0 };
        let typed = if recording {
            let n = ((t - 3.2) * 34.0).max(0.0) as usize;
            let full = "What struck me was that IQ was not the only difference";
            full.chars().take(n).collect::<String>()
        } else {
            String::new()
        };
        let caret = if recording && (t * 2.0).fract() < 0.5 { 1.0 } else { 0.0 };

        let wave: Vec<Svgr> = (0..28)
            .map(|i| {
                let amp = if recording {
                    let env = ((t - 3.1) / 0.3).clamp(0.0, 1.0);
                    4.0 + 26.0 * env * (0.35 + 0.65 * ((i as f32 * 1.9 + t * 11.0).sin().abs()))
                } else {
                    4.0
                };
                let x = 1018.0 + i as f32 * 17.0;
                fframes::svgr!(
                    <rect x={x} y={906.0 - amp} width="9" height={amp} rx="4.5" fill={if recording { BLUE } else { INK_SOFT }} opacity={if recording { 1.0 } else { 0.35 }} />
                )
            })
            .collect();

        let panel = fframes::svgr!(
            <g opacity={p_op} transform={format!("translate(0 {p_y})")}>
                <rect x="988" y="300" width="836" height="692" rx="26" fill={INK} opacity="0.12" />
                <rect x="980" y="292" width="836" height="692" rx="26" fill={CARD} stroke={INK} stroke-width="3" />

                <g transform="rotate(-1.1 1120 336)">
                    <rect x="1008" y="318" width={brand_w + 36.0} height="22" rx="4" fill={YELLOW} fill-opacity="0.9" />
                    <text x="1012" y="338" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="27" fill={INK}>
                        "RIFF ECHO!"
                    </text>
                </g>
                <text x="1780" y="336" text-anchor="end" font-family={BODY} font-weight={BODY_B} font-size="26" fill={INK_SOFT}>
                    "×"
                </text>

                // mode tabs
                <rect x="1008" y="360" width="800" height="46" rx="10" fill={PAPER_DEEP} />
                <rect x="1268" y="364" width="176" height="38" rx="8" fill={BLUE} />
                <text x="1044" y="390" font-family={BODY} font-weight={BODY_B} font-size="21" fill={INK_SOFT}>"Xem"</text>
                <text x="1356" y="390" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="21" fill={CARD}>"Luyện"</text>
                <text x="1490" y="390" font-family={BODY} font-weight={BODY_B} font-size="21" fill={INK_SOFT}>"Nghe chép"</text>

                // progress
                <text x="1008" y="440" font-family={BODY} font-weight={BODY_SB} font-size="18" letter-spacing="1.6" fill={INK_SOFT}>
                    "ĐÃ LUYỆN"
                </text>
                <rect x="1165" y="425" width="340" height="12" rx="6" fill={PAPER_DEEP} />
                <rect x="1165" y="425" width="26" height="12" rx="6" fill={BLUE} />
                <text x="1808" y="440" text-anchor="end" font-family={BODY} font-weight={BODY_B} font-size="19" fill={INK}>
                    "0/49"
                </text>

                // sentence card
                <rect x="1008" y="462" width="780" height="196" rx="14" fill={YELLOW} fill-opacity="0.30" stroke={INK} stroke-opacity="0.35" stroke-width="2" />
                <text x="1030" y="496" font-family={BODY} font-weight={BODY_B} font-size="18" letter-spacing="1.4" fill={BLUE}>
                    "CÂU 5 / 49 · 0:36 – 0:45 · 9 GIÂY"
                </text>
                <text x="1030" y="540" font-family={BODY} font-weight={BODY_B} font-size="27" fill={INK}>
                    "What struck me was that IQ was not the"
                </text>
                <text x="1030" y="574" font-family={BODY} font-weight={BODY_B} font-size="27" fill={INK}>
                    "only difference between my best and"
                </text>
                <text x="1030" y="608" font-family={BODY} font-weight={BODY_B} font-size="27" fill={INK}>
                    "my worst students."
                </text>
                <text x="1030" y="640" font-family={BODY} font-weight={BODY_SB} font-size="19" fill={INK_SOFT}>
                    "Điều khiến tôi bất ngờ là IQ không phải khác biệt duy nhất…"
                </text>

                // buttons
                <g transform={format!("translate(1038 700) scale({press}) translate(-1038 -700)")}>
                    <rect x="1008" y="672" width="368" height="62" rx="12" fill={CARD} stroke={INK} stroke-width="2.5" />
                    <path d="M1042 692 l16 11 -16 11 z" fill={INK} />
                    <text x="1072" y="712" font-family={BODY} font-weight={BODY_B} font-size="23" fill={INK}>"Nghe mẫu"</text>
                </g>
                <g transform={format!("translate(1428 703) scale({press}) translate(-1428 -703)")}>
                    <rect x="1396" y="672" width="392" height="62" rx="12" fill={BLUE} />
                    <rect x="1428" y="688" width="13" height="22" rx="6.5" fill={CARD} />
                    <path d="M1422 704 a13 13 0 0 0 26 0" fill="none" stroke={CARD} stroke-width="3" stroke-linecap="round" />
                    <path d="M1435 717 v6" stroke={CARD} stroke-width="3" stroke-linecap="round" />
                    <text x="1468" y="712" font-family={BODY} font-weight={BODY_B} font-size="23" fill={CARD}>"Ghi âm"</text>
                    <circle cx="1570" cy="703" r="7" fill={if recording { RED } else { CARD }} opacity={if recording { (t * 3.0).sin().abs() } else { 0.5 }} />
                </g>

                // live transcript
                <rect x="1008" y="758" width="780" height="196" rx="14" fill={PAPER} stroke={INK} stroke-opacity="0.22" stroke-width="2" />
                <text x="1030" y="792" font-family={BODY} font-weight={BODY_B} font-size="17" letter-spacing="2.2" fill={BLUE}>
                    "MÁY NGHE"
                </text>
                <text x="1762" y="792" text-anchor="end" font-family={BODY} font-weight={BODY_SB} font-size="17" fill={INK_SOFT}>
                    {if recording { "đang nghe…" } else { "chờ ghi âm" }}
                </text>
                <text x="1030" y="834" font-family={BODY} font-weight={BODY_SB} font-size="23" fill={INK}>
                    {typed.clone()}
                </text>
                <rect x={1036.0 + (typed.chars().count() as f32) * 11.2} y="814" width="2.5" height="26" fill={BLUE} opacity={caret} />
                {if recording {
                    fframes::svgr!(<g>{wave}</g>)
                } else {
                    fframes::svgr!(
                        <text x="1398" y="874" text-anchor="middle" font-family={BODY} font-weight={BODY_SB} font-size="19" fill={INK_SOFT}>
                            "Bấm Ghi âm, nói lại câu trên."
                        </text>
                    )
                }}
                <text x="1030" y="934" font-family={BODY} font-weight={BODY_SB} font-size="18" fill={INK_SOFT}>
                    "Audio ở lại trên máy bạn — mặc định on-device."
                </text>
            </g>
        );

        fframes::svgr!(
            <g opacity={fade}>
                <g>{kicker(150.0, "01 — LUYỆN NHẮC LẠI")}</g>
                <text
                    x="96"
                    y="238"
                    font-family={DISPLAY}
                    font-weight={DISPLAY_B}
                    font-size="72"
                    letter-spacing="-2.4"
                    fill={INK}
                    transform={format!("translate(0 {})", rise(&frame, 0.1))}
                >
                    "Chọn câu. Nghe một riff. Nói lại."
                </text>
                <text
                    x="96"
                    y="970"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="24"
                    fill={INK_SOFT}
                    opacity={appear(&frame, 1.1, 0.5)}
                >
                    "Video có phụ đề EN — chọn câu ngay trong transcript, không rời tab."
                </text>
                {video_card}
                {panel}
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 3

const WORDS: [(&str, bool); 18] = [
    ("What", true),
    ("struck", true),
    ("me", true),
    ("was", true),
    ("that", true),
    ("IQ", true),
    ("was", true),
    ("not", true),
    ("the", false),
    ("only", true),
    ("difference", true),
    ("between", true),
    ("my", false),
    ("best", true),
    ("and", true),
    ("my", true),
    ("worst", true),
    ("students", true),
];

#[derive(Debug)]
struct DiffScene;

impl Scene for DiffScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(S3)
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let fade = 1.0;
        let size = 28usize;
        let gap = 8.0;
        let pad = 14.0;
        let line_height = 58.0;
        let max_w = 1150.0;
        let start_x = 178.0;

        let widths: Vec<f32> = WORDS
            .iter()
            .map(|(w, _)| text_w(&mut frame, ctx, w, BODY, size, BODY_B) + pad * 2.0)
            .collect();

        // Two lines keep every chip inside the card.
        let mut lines: Vec<Vec<usize>> = vec![vec![]];
        let mut line_w = 0.0;
        for (i, w) in widths.iter().enumerate() {
            let add = if lines.last().unwrap().is_empty() { *w } else { *w + gap };
            if line_w + add > max_w && !lines.last().unwrap().is_empty() {
                lines.push(vec![]);
                line_w = 0.0;
            }
            let add = if lines.last().unwrap().is_empty() { *w } else { *w + gap };
            line_w += add;
            lines.last_mut().unwrap().push(i);
        }

        let target_rows: Vec<Svgr> = lines
            .iter()
            .enumerate()
            .map(|(row, words)| {
                let y = 436.0 + row as f32 * line_height;
                let mut x = start_x;
                let chips: Vec<Svgr> = words
                    .iter()
                    .map(|&i| {
                        let p = appear(&frame, 0.30 + i as f32 * 0.035, 0.34);
                        let cx = x;
                        x += widths[i] + gap;
                        fframes::svgr!(
                            <g opacity={p} transform={format!("translate({} {})", cx, y + (1.0 - p) * 18.0)}>
                                <rect width={widths[i]} height="50" rx="8" fill={PAPER_DEEP} />
                                <text
                                    x={pad}
                                    y="36"
                                    font-family={BODY}
                                    font-weight={BODY_B}
                                    font-size={size}
                                    fill={INK}
                                >
                                    {WORDS[i].0}
                                </text>
                            </g>
                        )
                    })
                    .collect();
                fframes::svgr!(<g>{chips}</g>)
            })
            .collect();

        let heard_rows: Vec<Svgr> = lines
            .iter()
            .enumerate()
            .map(|(row, words)| {
                let y = 596.0 + row as f32 * line_height;
                let mut x = start_x;
                let chips: Vec<Svgr> = words
                    .iter()
                    .map(|&i| {
                        let present = WORDS[i].1;
                        let p = appear(&frame, 1.35 + i as f32 * 0.035, 0.34);
                        let cx = x;
                        x += widths[i] + gap;
                        if present {
                            fframes::svgr!(
                                <g opacity={p} transform={format!("translate({} {})", cx, y + (1.0 - p) * 18.0)}>
                                    <rect width={widths[i]} height="50" rx="8" fill={CARD} stroke={BLUE} stroke-opacity="0.5" stroke-width="2" />
                                    <text
                                        x={pad}
                                        y="36"
                                        font-family={BODY}
                                        font-weight={BODY_B}
                                        font-size={size}
                                        fill={INK}
                                    >
                                        {WORDS[i].0}
                                    </text>
                                </g>
                            )
                        } else {
                            let flash = appear(&frame, 2.7, 0.4);
                            fframes::svgr!(
                                <g opacity={p.max(flash)} transform={format!("translate({} {})", cx, y + (1.0 - p) * 18.0)}>
                                    <rect
                                        width={widths[i]}
                                        height="50"
                                        rx="8"
                                        fill={RED}
                                        fill-opacity="0.08"
                                        stroke={RED}
                                        stroke-width="2.5"
                                        stroke-dasharray="6 5"
                                    />
                                    <text
                                        x={pad}
                                        y="36"
                                        font-family={BODY}
                                        font-weight={BODY_B}
                                        font-size={size}
                                        fill={RED}
                                        opacity="0.9"
                                    >
                                        {WORDS[i].0}
                                    </text>
                                    <rect x={pad - 2.0} y="27" width={widths[i] - pad * 2.0 + 4.0} height="2.5" fill={RED} />
                                </g>
                            )
                        }
                    })
                    .collect();
                fframes::svgr!(<g>{chips}</g>)
            })
            .collect();

        let stamp_p = stamp_in(&frame, 3.0);
        let correct: usize = WORDS.iter().filter(|(_, ok)| *ok).count();
        let missing = WORDS.len() - correct;

        fframes::svgr!(
            <g opacity={fade}>
                <g>{kicker(150.0, "02 — KIỂM TRA")}</g>
                <text
                    x="96"
                    y="238"
                    font-family={DISPLAY}
                    font-weight={DISPLAY_B}
                    font-size="72"
                    letter-spacing="-2.4"
                    fill={INK}
                    transform={format!("translate(0 {})", rise(&frame, 0.1))}
                >
                    "So từng từ với câu gốc."
                </text>
                <text
                    x="96"
                    y="304"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="28"
                    fill={INK_SOFT}
                    opacity={appear(&frame, 0.25, 0.5)}
                >
                    "Word-level diff — biết chính xác mình thiếu chữ nào."
                </text>

                <g opacity={appear(&frame, 0.05, 0.42)} transform={format!("translate(0 {})", rise(&frame, 0.05))}>
                    <rect x="146" y="360" width="1640" height="540" rx="26" fill={INK} opacity="0.12" />
                    <rect x="138" y="352" width="1640" height="540" rx="26" fill={CARD} stroke={INK} stroke-width="3" />

                    <text x="178" y="412" font-family={BODY} font-weight={BODY_B} font-size="19" letter-spacing="2.6" fill={BLUE}>
                        "CÂU GỐC · 18 TỪ"
                    </text>
                    <text x="178" y="572" font-family={BODY} font-weight={BODY_B} font-size="19" letter-spacing="2.6" fill={BLUE}>
                        "MÁY NGHE"
                    </text>
                    <text x="330" y="572" font-family={BODY} font-weight={BODY_SB} font-size="19" fill={RED}>
                        {format!("thiếu {missing} từ")}
                    </text>

                    {target_rows}
                    {heard_rows}

                    // score stamp
                    <g
                        opacity={stamp_p.clamp(0.0, 1.0)}
                        transform={format!(
                            "translate(1580 400) rotate(-3) scale({}) translate(-1580 -400)",
                            (0.5 + 0.5 * stamp_p.clamp(0.0, 1.3)).max(0.0)
                        )}
                    >
                        <rect x="1380" y="352" width="360" height="96" rx="12" fill={YELLOW} stroke={INK} stroke-width="2.5" />
                        <text x="1404" y="394" font-family={BODY} font-weight={BODY_BLK} font-size="30" fill={INK}>
                            {format!("ĐÚNG {correct}/18 TỪ")}
                        </text>
                        <text x="1404" y="428" font-family={BODY} font-weight={BODY_SB} font-size="20" fill={RED}>
                            {format!("{missing} từ còn thiếu — dễ thấy ngay")}
                        </text>
                    </g>

                    <path d="M178 800 H1738" stroke={INK} stroke-opacity="0.18" stroke-width="2" />
                    <text x="178" y="856" font-family={BODY} font-weight={BODY_SB} font-size="24" fill={INK_SOFT}>
                        "Text-match chữ Máy nghe nghe được — không phải điểm phát âm."
                    </text>
                    <text x="1738" y="856" text-anchor="end" font-family={BODY} font-weight={BODY_B} font-size="22" fill={BLUE}>
                        "HỌC TỪ CÁI MÌNH NÓI SAI"
                    </text>
                </g>
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 4

#[derive(Debug)]
struct FinaleScene;

impl Scene for FinaleScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(S4)
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let feature_fade = 1.0;

        let cards = [
            (
                "Xem",
                "Highlight câu đang nói, tự cuộn.",
                "icon-eye",
            ),
            (
                "Nghe chép",
                "Nghe một câu, gõ lại, chấm diff từng từ.",
                "icon-keys",
            ),
            (
                "Tây Du Ký",
                "81 kiếp nạn, mỗi câu đã kiểm tra",
                "icon-scroll",
            ),
        ];

        let cards_svg: Vec<Svgr> = cards
            .iter()
            .enumerate()
            .map(|(i, (title, desc, icon))| {
                let p = appear(&frame, 0.25 + i as f32 * 0.12, 0.45);
                let x = 96.0 + i as f32 * 592.0;
                let dy = (1.0 - p) * 40.0;
                fframes::svgr!(
                    <g opacity={p} transform={format!("translate(0 {dy})")}>
                        <rect x={x + 8.0} y="378" width="560" height="380" rx="24" fill={INK} opacity="0.10" />
                        <rect x={x} y="370" width="560" height="380" rx="24" fill={CARD} stroke={INK} stroke-width="3" />
                        <circle cx={x + 72.0} cy="442" r="34" fill={PAPER_DEEP} />
                        {match *icon {
                            "icon-eye" => fframes::svgr!(
                                <g transform={format!("translate({} 410) scale(1.35)", x + 48.0)} fill="none" stroke={BLUE} stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M0 24 C7 12 17 6 24 6 C31 6 41 12 48 24 C41 36 31 42 24 42 C17 42 7 36 0 24 Z" />
                                    <circle cx="24" cy="24" r="7" fill={BLUE} stroke="none" />
                                </g>
                            ),
                            "icon-keys" => fframes::svgr!(
                                <g transform={format!("translate({} 406) ", x + 44.0)} fill="none" stroke={BLUE} stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                    <rect x="0" y="10" width="56" height="34" rx="7" />
                                    <path d="M10 20 h5 M21 20 h5 M32 20 h5 M43 20 h4 M10 30 h5 M21 30 h26 M56 30 h0" />
                                </g>
                            ),
                            _ => fframes::svgr!(
                                <g transform={format!("translate({} 408)", x + 48.0)} fill="none" stroke={BLUE} stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M14 0 h30 v44 h-30 Z M14 0 c0 6 30 6 30 0 M14 44 c0 -6 30 -6 30 0" />
                                    <path d="M22 16 h14 M22 25 h14 M22 34 h8" />
                                    <circle cx="50" cy="8" r="6" fill={YELLOW} stroke={INK} stroke-width="2" />
                                </g>
                            ),
                        }}
                        <text x={x + 44.0} y="536" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="46" letter-spacing="-1.4" fill={INK}>
                            {*title}
                        </text>
                        <text x={x + 44.0} y="590" font-family={BODY} font-weight={BODY_SB} font-size="26" fill={INK_SOFT}>
                            {*desc}
                        </text>
                        {if i == 0 {
                            fframes::svgr!(
                                <text x={x + 44.0} y="624" font-family={BODY} font-weight={BODY_SB} font-size="26" fill={INK_SOFT}>
                                    "Bấm câu để tua."
                                </text>
                            )
                        } else if i == 2 {
                            fframes::svgr!(
                                <text x={x + 44.0} y="624" font-family={BODY} font-weight={BODY_SB} font-size="26" fill={INK_SOFT}>
                                    "tiến một bước."
                                </text>
                            )
                        } else {
                            Svgr::default()
                        }}
                        <path d={format!("M{} 640 H{}", x + 44.0, x + 516.0)} stroke={INK} stroke-opacity="0.15" stroke-width="2" />
                        <text x={x + 44.0} y="690" font-family={BODY} font-weight={BODY_B} font-size="19" letter-spacing="2" fill={BLUE}>
                            {match *title {
                                "Xem" => "PHÁT LIÊN TỤC",
                                "Nghe chép" => "GÕ · DIFF",
                                _ => "GAME LOCAL",
                            }}
                        </text>
                    </g>
                )
            })
            .collect();

        let feature_view = fframes::svgr!(
            <g opacity={feature_fade}>
                <g>{kicker(150.0, "03 — TRỌN BỘ CÔNG CỤ")}</g>
                <text
                    x="96"
                    y="252"
                    font-family={DISPLAY}
                    font-weight={DISPLAY_B}
                    font-size="76"
                    letter-spacing="-2.6"
                    fill={INK}
                    transform={format!("translate(0 {})", rise(&frame, 0.1))}
                >
                    "Xem, luyện, nghe chép — một chỗ."
                </text>
                {cards_svg}
                <text
                    x="96"
                    y="860"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="26"
                    fill={INK_SOFT}
                    opacity={appear(&frame, 1.4, 0.5)}
                >
                    "Phụ đề song ngữ, tra từ 500 ký tự, dịch và AI đều là tuỳ chọn."
                </text>
                <g opacity={appear(&frame, 1.7, 0.5)}>
                    {pill(96.0, 900.0, 196.0, 50.0, CARD, INK)}
                    <text x="194" y="933" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="21" fill={INK}>"Miễn phí"</text>
                    {pill(308.0, 900.0, 240.0, 50.0, CARD, INK)}
                    <text x="428" y="933" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="21" fill={INK}>"Không tài khoản"</text>
                    {pill(564.0, 900.0, 268.0, 50.0, CARD, INK)}
                    <text x="698" y="933" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="21" fill={INK}>"Chạy trên máy bạn"</text>
                </g>
            </g>
        );

        // -- end card
        let s = t - 4.4;
        let icon_p = pop_in(&frame, 4.55, 0.55);
        let word = "RIFF ECHO!";
        let w_word = text_w(&mut frame, ctx, word, DISPLAY, 150, DISPLAY_B);
        let hl = appear(&frame, 4.95, 0.5);
        let tag_p = appear(&frame, 5.25, 0.5);
        let cta_p = pop_in(&frame, 5.75, 0.7);
        let end_op = smooth(s / 0.22);
        let hl_w = ((w_word + 28.0) * hl).max(0.5);

        let confetti: Vec<Svgr> = (0..10)
            .map(|i| {
                let p = appear(&frame, 4.75 + i as f32 * 0.045, 0.45);
                let angle = i as f32 * 36.0;
                let (sin, cos) = angle.to_radians().sin_cos();
                let r = 150.0 + (i % 3) as f32 * 30.0;
                let x = 960.0 + cos * r;
                let y = 300.0 + sin * r * 0.62;
                let color = match i % 3 {
                    0 => YELLOW,
                    1 => BLUE,
                    _ => RED,
                };
                fframes::svgr!(
                    <g opacity={p * 0.75} transform={format!("translate({x} {y}) rotate({})", angle * 0.7)}>
                        <rect x="-12" y="-4" width="24" height="8" rx="3" fill={color} />
                    </g>
                )
            })
            .collect();

        let end = fframes::svgr!(
            <g opacity={end_op}>
                <rect width="1920" height="1080" fill={PAPER} />
                {confetti}
                <g
                    opacity={icon_p.clamp(0.0, 1.0) * appear(&frame, 4.55, 0.2)}
                    transform={format!(
                        "translate(960 300) scale({}) translate(-960 -300)",
                        (0.55 + 0.45 * icon_p).max(0.0)
                    )}
                >
                    {brand_icon(864.0, 204.0, 192.0)}
                </g>

                <g opacity={appear(&frame, 4.85, 0.5)} transform={format!("rotate(-1.2 {} 520)", 960.0)}>
                    <rect
                        x={960.0 - w_word / 2.0 - 14.0}
                        y="452"
                        width={hl_w}
                        height="70"
                        rx="6"
                        fill={YELLOW}
                        fill-opacity="0.9"
                    />
                    <text
                        x="960"
                        y="520"
                        text-anchor="middle"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size="150"
                        letter-spacing="-5"
                        fill={INK}
                    >
                        {word}
                    </text>
                </g>

                <g opacity={tag_p} transform={format!("translate(0 {})", (1.0 - tag_p) * 26.0)}>
                    <text
                        x="960"
                        y="618"
                        text-anchor="middle"
                        font-family={BODY}
                        font-weight={BODY_B}
                        font-size="46"
                        fill={INK}
                    >
                        "Biến YouTube thành phòng luyện nói."
                    </text>
                    <text
                        x="960"
                        y="668"
                        text-anchor="middle"
                        font-family={BODY}
                        font-weight={BODY_SB}
                        font-size="27"
                        fill={INK_SOFT}
                    >
                        "Nghe một câu. Nói lại. So từng từ. Không rời YouTube."
                    </text>
                </g>

                <g opacity={tag_p}>
                    {pill(640.0, 706.0, 186.0, 46.0, CARD, INK)}
                    <text x="733" y="736" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="20" fill={INK}>"Miễn phí"</text>
                    {pill(840.0, 706.0, 222.0, 46.0, CARD, INK)}
                    <text x="951" y="736" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="20" fill={INK}>"Không tài khoản"</text>
                    {pill(1076.0, 706.0, 240.0, 46.0, CARD, INK)}
                    <text x="1196" y="736" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="20" fill={INK}>"Chạy trên máy bạn"</text>
                </g>

                <g
                    opacity={cta_p.clamp(0.0, 1.0) * appear(&frame, 5.75, 0.2)}
                    transform={format!(
                        "translate(960 818) scale({}) translate(-960 -818)",
                        (0.7 + 0.3 * cta_p).max(0.0)
                    )}
                >
                    <rect x="720" y="772" width="480" height="92" rx="46" fill={BLUE} />
                    <rect x="720" y="772" width="480" height="92" rx="46" fill="none" stroke={INK} stroke-width="3" />
                    <text x="960" y="831" text-anchor="middle" font-family={BODY} font-weight={BODY_BLK} font-size="32" fill={CARD}>
                        "Cài trên Chrome"
                    </text>
                    <path d="M1124 810 l16 11 -16 11 z" fill={YELLOW} />
                </g>

                <text
                    x="960"
                    y="918"
                    text-anchor="middle"
                    font-family={BODY}
                    font-weight={BODY_SB}
                    font-size="22"
                    fill={INK_SOFT}
                    opacity={appear(&frame, 6.05, 0.5)}
                >
                    "github.com/nam278/riffecho · Chrome 114+ · MIT"
                </text>
            </g>
        );

        fframes::svgr!(<g>{feature_view}{end}</g>)
    }
}
