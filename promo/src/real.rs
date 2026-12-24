//! The "real surfaces" cut: the same brand film, but the Chrome side panel and
//! the iOS app come straight from the product — a Playwright recording of the
//! shipped panel bundle and a simulator screenshot of the shipped app — instead
//! of SVG stand-ins.
//!
//! Scenes: hook, Chrome, phone, end card. 26.3 s at 1920×1080.

use fframes::{
    AudioMap, Clip, Duration, FFramesContext, Frame, Scene, Scenes, Svgr, Video,
};
use fframes::AudioTimestamp::*;
use fframes::{AudioTrack, Color};

use super::{
    BODY, BODY_B, BODY_SB, BLUE, CARD, DISPLAY, DISPLAY_B, HEIGHT, INK, INK_SOFT, PAPER,
    RED, RiffechoPromoMedia, WIDTH, YELLOW, appear, brand_icon, pop_in, rise, smooth, text_w,
};

const R1: f32 = 4.2;
const R2: f32 = 9.2;
const R3: f32 = 7.0;
const R4: f32 = 7.0;
const TOTAL: f32 = R1 + R2 + R3 + R4;
const CUT2: f32 = R1;
const CUT3: f32 = R1 + R2;
const CUT4: f32 = R1 + R2 + R3;

#[derive(Debug)]
pub struct RealPromoVideo<'a> {
    hook: HookScene<'a>,
    panel: PanelScene<'a>,
    phone: PhoneScene<'a>,
    end: EndScene<'a>,
}

impl<'a> RealPromoVideo<'a> {
    pub fn new(media: &'a RiffechoPromoMedia) -> Self {
        Self {
            hook: HookScene { media },
            panel: PanelScene {
                clip: Clip::new("panel.mp4", 0.0..R2 as f64),
            },
            phone: PhoneScene { media },
            end: EndScene { media },
        }
    }
}

impl Video for RealPromoVideo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::hex(PAPER);

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(TOTAL)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::from([
            AudioTrack::new("music_real.flac", Second(0.)..Eof).gain_db(-3.),
            AudioTrack::new("thud.wav", Second(CUT2)..Eof).gain_db(-14.),
            AudioTrack::new("thud.wav", Second(CUT3)..Eof).gain_db(-14.),
            AudioTrack::new("thud.wav", Second(CUT4)..Eof).gain_db(-14.),
            AudioTrack::new("stamp.wav", Second(CUT2 + 6.9)..Eof).gain_db(-11.),
            AudioTrack::new("pop.wav", Second(CUT4 + 0.35)..Eof).gain_db(-10.),
            AudioTrack::new("boom.wav", Second(CUT4)..Eof).gain_db(-10.),
        ])
    }

    fn define_scenes(&self) -> Scenes<'_> {
        Scenes::from(vec![
            &self.hook as &dyn Scene,
            &self.panel,
            &self.phone,
            &self.end,
        ])
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let progress = (t / TOTAL * 1728.0).max(0.5);
        let brand_w = text_w(&mut frame, ctx, "RIFF ECHO!", DISPLAY, 30, DISPLAY_B);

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

        let scene_no = if t < CUT2 {
            "01"
        } else if t < CUT3 {
            "02"
        } else if t < CUT4 {
            "03"
        } else {
            "04"
        };

        let header = if t < CUT4 {
            fframes::svgr!(
            <g>
                {brand_icon(96.0, 44.0, 50.0)}
                <g transform="rotate(-1.2 238 78)">
                    <rect x="154" y="62" width={brand_w + 12.0} height="24" rx="4" fill={YELLOW} fill-opacity="0.9" />
                    <text
                        x="158"
                        y="84"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size="30"
                        letter-spacing="-0.6"
                        fill={INK}
                    >
                        "RIFF ECHO!"
                    </text>
                </g>
                <text
                    x="1824"
                    y="82"
                    text-anchor="end"
                    font-family={BODY}
                    font-weight={BODY_B}
                    font-size="20"
                    letter-spacing="3"
                    fill={INK_SOFT}
                >
                    {format!("CHROME + MOBILE · {scene_no} / 04")}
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
                    "RIFF ECHO — CHROME EXTENSION + iOS / ANDROID"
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


// ---------------------------------------------------------------- media bridge

/// `include_media_dir!` embeds images, fonts and audio, but it does not accept
/// video files. The provider delegates everything to the generated media and
/// adds the one screen capture as a runtime video source.
#[derive(Debug)]
pub struct RealMedia<'a> {
    base: &'a RiffechoPromoMedia,
    video: fframes::media::VideoMedia,
}

impl<'a> RealMedia<'a> {
    pub fn new(base: &'a RiffechoPromoMedia, video_path: impl Into<std::path::PathBuf>) -> Self {
        Self {
            base,
            video: fframes::media::VideoMedia {
                metadata: None,
                path: video_path.into(),
            },
        }
    }
}

impl<'a> fframes::MediaProvider<'a> for RealMedia<'a> {
    fn resolve_audio(&'a self, name: &str) -> Option<&'a fframes::AudioData<'a>> {
        self.base.resolve_audio(name)
    }

    fn resolve_image(&'a self, name: &str) -> Option<&'a fframes::media::ImageData<'a>> {
        self.base.resolve_image(name)
    }

    fn resolve_subtitles(&'a self, name: &str) -> Option<&'a fframes::media::Subtitles> {
        self.base.resolve_subtitles(name)
    }

    fn resolve_video(&'a self, name: &str) -> Option<&'a fframes::media::VideoMedia> {
        (name == "panel.mp4").then_some(&self.video)
    }

    fn populate_font_source(&'a self, font_source: &mut dyn fframes::FontSource) {
        self.base.populate_font_source(font_source);
    }

    fn populate_image_source(
        &'a self,
        image_data: &mut std::collections::HashMap<String, std::sync::Arc<fframes::usvgr::PreloadedImageData>>,
    ) {
        self.base.populate_image_source(image_data);
    }

    fn get_all_audio_data(&self) -> Vec<(&fframes::AudioData<'_>, &str)> {
        self.base.get_all_audio_data()
    }

    fn get_all_font_data(&self) -> Vec<(&[u8], &str)> {
        self.base.get_all_font_data()
    }

    fn get_all_image_data(&self) -> Vec<(&fframes::media::ImageData<'_>, &str)> {
        self.base.get_all_image_data()
    }

    fn get_all_video_data(&self) -> Vec<(&fframes::media::VideoMedia, &str)> {
        vec![(&self.video, "panel.mp4")]
    }

    fn get_all_subtitle_data(&self) -> Vec<(&fframes::media::Subtitles, &str)> {
        self.base.get_all_subtitle_data()
    }
}

// ---------------------------------------------------------------- helpers

fn panel_frame<'a>(
    href: std::sync::Arc<fframes::usvgr::PreloadedImageData>,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    id: &'static str,
    label: Option<&'a str>,
) -> Svgr<'a> {
    let r = 16.0;
    let screen_r = 10.0;
    let tag = label.map(|label| {
        fframes::svgr!(
            <g>
                <circle cx={x + 9.0} cy={y - 24.0} r="6" fill={RED} />
                <text
                    x={x + 24.0}
                    y={y - 16.0}
                    font-family={BODY}
                    font-weight={BODY_B}
                    font-size="18"
                    letter-spacing="2.6"
                    fill={INK_SOFT}
                >
                    {label}
                </text>
            </g>
        )
    });

    fframes::svgr!(
        <g>
            <defs>
                <clipPath id={id}>
                    <rect x={x} y={y} width={w} height={h} rx={screen_r} />
                </clipPath>
            </defs>
            <rect x={x + 12.0} y={y + 14.0} width={w} height={h} rx={r} fill={INK} opacity="0.13" />
            <rect x={x} y={y} width={w} height={h} rx={r} fill={CARD} stroke={INK} stroke-width="3" />
            <image
                href={href}
                x={x}
                y={y}
                width={w}
                height={h}
                preserveAspectRatio="xMidYMid slice"
                clip-path={format!("url(#{id})")}
            />
            {tag}
        </g>
    )
}

fn phone_frame<'a>(
    href: std::sync::Arc<fframes::usvgr::PreloadedImageData>,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    id: &'static str,
    label: Option<&'a str>,
) -> Svgr<'a> {
    let bezel = 12.0;
    let outer_w = w + bezel * 2.0;
    let outer_h = h + bezel * 2.0;
    let tag = label.map(|label| {
        fframes::svgr!(
            <text
                x={x}
                y={y - 18.0}
                font-family={BODY}
                font-weight={BODY_B}
                font-size="18"
                letter-spacing="2.6"
                fill={INK_SOFT}
            >
                {label}
            </text>
        )
    });

    let screen_x = x + bezel;
    let screen_y = y + bezel;

    fframes::svgr!(
        <g>
            <defs>
                <clipPath id={id}>
                    <rect x={screen_x} y={screen_y} width={w} height={h} rx="44" />
                </clipPath>
            </defs>
            <rect
                x={x + 14.0}
                y={y + 18.0}
                width={outer_w}
                height={outer_h}
                rx="58"
                fill={INK}
                opacity="0.13"
            />
            <rect x={x} y={y} width={outer_w} height={outer_h} rx="58" fill={INK} />
            <rect
                x={screen_x}
                y={screen_y}
                width={w}
                height={h}
                rx="44"
                fill={CARD}
            />
            <image
                href={href}
                x={screen_x}
                y={screen_y}
                width={w}
                height={h}
                preserveAspectRatio="xMidYMid slice"
                clip-path={format!("url(#{id})")}
            />
            <rect x={x - 5.0} y={y + 150.0} width="6" height="58" rx="3" fill={INK} />
            <rect x={x - 5.0} y={y + 228.0} width="6" height="58" rx="3" fill={INK} />
            <rect
                x={x + outer_w - 1.0}
                y={y + 190.0}
                width="6"
                height="96"
                rx="3"
                fill={INK}
            />
            {tag}
        </g>
    )
}

fn chip<'a>(x: f32, y: f32, w: f32, label: &'a str, fill: &'a str) -> Svgr<'a> {
    fframes::svgr!(
        <g>
            <rect
                x={x}
                y={y}
                width={w}
                height="44"
                rx="22"
                fill={fill}
                stroke={INK}
                stroke-width="2"
                stroke-opacity="0.55"
            />
            <text
                x={x + w / 2.0}
                y={y + 29.0}
                text-anchor="middle"
                font-family={BODY}
                font-weight={BODY_B}
                font-size="18"
                letter-spacing="0.4"
                fill={INK}
            >
                {label}
            </text>
        </g>
    )
}

fn bullet<'a>(x: f32, y: f32, label: &'a str) -> Svgr<'a> {
    fframes::svgr!(
        <g>
            <circle cx={x} cy={y - 7.0} r="5.5" fill={RED} />
            <text
                x={x + 22.0}
                y={y}
                font-family={BODY}
                font-weight={BODY_SB}
                font-size="24"
                fill={INK}
            >
                {label}
            </text>
        </g>
    )
}

// ---------------------------------------------------------------- scene 1

#[derive(Debug)]
struct HookScene<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for HookScene<'_> {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(R1)
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let panel = self.media.panel_still_png.href();
        let phone = self.media.mobile_still_png.href();

        let kicker = appear(&frame, 0.0, 0.4);
        let line1 = rise(&frame, 0.0);
        let line2 = rise(&frame, 0.08);
        let line3 = rise(&frame, 0.16);
        let body = appear(&frame, 0.45, 0.5);
        let chip_in = appear(&frame, 0.7, 0.5);
        let devices = appear(&frame, 0.0, 0.55);

        let hl_w = 760.0;
        let hl_p = smooth((t - 0.32) / 0.7);

        let panel_tilt = -3.2 + (1.0 - devices) * 5.0;
        let phone_tilt = 2.4 - (1.0 - devices) * 4.0;
        let panel_y = 150.0 + (1.0 - devices) * 40.0;
        let phone_y = 130.0 + (1.0 - devices) * 50.0;

        fframes::svgr!(
            <g>
                <g opacity={kicker}>
                    <circle cx="100" cy="252" r="7" fill={RED} />
                    <text
                        x="122"
                        y="260"
                        font-family={BODY}
                        font-weight={BODY_B}
                        font-size="21"
                        letter-spacing="3.4"
                        fill={BLUE}
                    >
                        "RIFF ECHO · LUYỆN NÓI TRÊN YOUTUBE"
                    </text>
                </g>

                <g transform={format!("translate(0 {line1})")}>
                    <text
                        x="96"
                        y="380"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size="92"
                        fill={INK}
                    >
                        "Học tiếng Anh"
                    </text>
                </g>
                {fframes::svgr!(
                    <rect
                        x="96"
                        y="440"
                        width={(hl_w * hl_p).max(0.5)}
                        height="46"
                        rx="6"
                        fill={YELLOW}
                        fill-opacity="0.92"
                        transform="rotate(-0.7 96 440)"
                    />
                )}
                <g transform={format!("translate(0 {line2})")}>
                    <text
                        x="96"
                        y="484"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size="92"
                        fill={INK}
                    >
                        "ngay trên video"
                    </text>
                </g>
                <g transform={format!("translate(0 {line3})")}>
                    <text
                        x="96"
                        y="588"
                        font-family={DISPLAY}
                        font-weight={DISPLAY_B}
                        font-size="92"
                        fill={INK}
                    >
                        "bạn đang xem."
                    </text>
                </g>

                <text
                    x="96"
                    y="668"
                    font-family={BODY}
                    font-weight={BODY_B}
                    font-size="31"
                    fill={INK_SOFT}
                    opacity={body}
                >
                    "Nghe một câu. Nhắc lại. Kiểm tra từng từ."
                </text>

                <g opacity={chip_in}>
                    {chip(96.0, 710.0, 262.0, "EXTENSION CHROME", CARD)}
                    {chip(374.0, 710.0, 210.0, "iOS · ANDROID", CARD)}
                    {chip(600.0, 710.0, 150.0, "MIỄN PHÍ", YELLOW)}
                </g>

                <g opacity={devices}>
                    <g transform={format!("translate(0 0) rotate({panel_tilt} 1330 {panel_y})")}>
                        {panel_frame(panel, 1180.0, panel_y, 300.0, 750.0, "clipHookPanel", None)}
                    </g>
                    <g transform={format!("translate(0 0) rotate({phone_tilt} 1570 {phone_y})")}>
                        {phone_frame(phone, 1404.0, phone_y, 330.0, 717.0, "clipHookPhone", None)}
                    </g>
                </g>
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 2

#[derive(Debug)]
struct PanelScene<'a> {
    clip: Clip<'a>,
}

impl Scene for PanelScene<'_> {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(R2)
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let copy = appear(&frame, 0.1, 0.6);
        let head1 = rise(&frame, 0.2);
        let head2 = rise(&frame, 0.32);
        let body = appear(&frame, 0.55, 0.6);
        let bullets = appear(&frame, 0.85, 0.6);
        let screen = appear(&frame, 0.1, 0.8);
        let shift = (1.0 - screen) * 46.0;

        let Some(image) = self.clip.image(&frame, ctx) else {
            return fframes::svgr!(<g />);
        };
        let href = image.href();

        let x = 1160.0;
        let y = 90.0;

        fframes::svgr!(
            <g>
                <g opacity={copy}>
                    <circle cx="100" cy="238" r="7" fill={RED} />
                    <text
                        x="122"
                        y="246"
                        font-family={BODY}
                        font-weight={BODY_B}
                        font-size="21"
                        letter-spacing="3.4"
                        fill={BLUE}
                    >
                        "01 · TRÊN CHROME"
                    </text>
                </g>

                <g transform={format!("translate(0 {head1})")}>
                    <text x="96" y="352" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="82" fill={INK}>
                        "Câu nào"
                    </text>
                </g>
                <g transform={format!("translate(0 {head2})")}>
                    <text x="96" y="444" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="82" fill={INK}>
                        "cũng luyện được."
                    </text>
                </g>

                <text x="96" y="528" font-family={BODY} font-weight={BODY_SB} font-size="27" fill={INK_SOFT} opacity={body}>
                    "Chọn câu trong transcript, nghe mẫu một"
                </text>
                <text x="96" y="566" font-family={BODY} font-weight={BODY_SB} font-size="27" fill={INK_SOFT} opacity={body}>
                    "lượt, nói lại, rồi so từng từ với câu gốc."
                </text>

                <g opacity={bullets}>
                    {bullet(102.0, 664.0, "Máy nghe trên máy, không gửi âm thanh")}
                    {bullet(102.0, 712.0, "Diff từng từ: thiếu, thừa, sai")}
                    {bullet(102.0, 760.0, "Một câu một riff — không tua cả video")}
                </g>

                <g opacity={0.9}>
                    <text x="102" y="838" font-family={BODY} font-weight={BODY_SB} font-size="19" letter-spacing="2.2" fill={INK_SOFT}>
                        "SIDE PANEL · 360 PX · BẢN THẬT"
                    </text>
                </g>

                <g opacity={screen} transform={format!("translate({shift} 0)")}>
                    {panel_frame(href, x, y, 360.0, 900.0, "clipPanelLive", None)}
                </g>
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 3

#[derive(Debug)]
struct PhoneScene<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for PhoneScene<'_> {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(R3)
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let phone = self.media.mobile_still_png.href();

        let copy = appear(&frame, 0.1, 0.6);
        let head1 = rise(&frame, 0.2);
        let head2 = rise(&frame, 0.32);
        let body = appear(&frame, 0.55, 0.6);
        let chips = appear(&frame, 0.95, 0.6);
        let screen = appear(&frame, 0.1, 0.9);
        let shift = (1.0 - screen) * 52.0;

        // A very slow push-in keeps the still alive without faking app motion.
        let zoom = 1.0 + (t / R3) * 0.018;
        let w = 402.0 * zoom;
        let h = 874.0 * zoom;
        let x = 1150.0 - (w - 402.0) / 2.0;
        let y = 92.0 - (h - 874.0) / 2.0;

        fframes::svgr!(
            <g>
                <g opacity={copy}>
                    <circle cx="100" cy="238" r="7" fill={RED} />
                    <text
                        x="122"
                        y="246"
                        font-family={BODY}
                        font-weight={BODY_B}
                        font-size="21"
                        letter-spacing="3.4"
                        fill={BLUE}
                    >
                        "02 · TRÊN ĐIỆN THOẠI"
                    </text>
                </g>

                <g transform={format!("translate(0 {head1})")}>
                    <text x="96" y="352" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="82" fill={INK}>
                        "Ra ngoài"
                    </text>
                </g>
                <g transform={format!("translate(0 {head2})")}>
                    <text x="96" y="444" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="82" fill={INK}>
                        "vẫn luyện."
                    </text>
                </g>

                <text x="96" y="528" font-family={BODY} font-weight={BODY_SB} font-size="27" fill={INK_SOFT} opacity={body}>
                    "Cùng một vòng nghe, nói, kiểm tra,"
                </text>
                <text x="96" y="566" font-family={BODY} font-weight={BODY_SB} font-size="27" fill={INK_SOFT} opacity={body}>
                    "trong app iOS và Android."
                </text>

                <g opacity={chips}>
                    {chip(96.0, 640.0, 176.0, "iOS · ANDROID", CARD)}
                    {chip(288.0, 640.0, 196.0, "KHÔNG TÀI KHOẢN", CARD)}
                    {chip(500.0, 640.0, 160.0, "TÂY DU KÝ", YELLOW)}
                </g>

                <g opacity={body}>
                    <text x="96" y="740" font-family={BODY} font-weight={BODY_SB} font-size="25" fill={INK_SOFT}>
                        "Máy nghe và kiểm tra chạy trên máy."
                    </text>
                    <text x="96" y="778" font-family={BODY} font-weight={BODY_SB} font-size="25" fill={INK_SOFT}>
                        "Âm thanh không rời khỏi thiết bị."
                    </text>
                </g>

                <g opacity={0.9}>
                    <text x="96" y="838" font-family={BODY} font-weight={BODY_SB} font-size="19" letter-spacing="2.2" fill={INK_SOFT}>
                        "APP THẬT · iOS SIMULATOR · ĐÚNG 18/18 TỪ"
                    </text>
                </g>

                <g opacity={screen} transform={format!("translate({shift} 0)")}>
                    {phone_frame(phone, x, y, w, h, "clipPhoneLive", None)}
                </g>
            </g>
        )
    }
}

// ---------------------------------------------------------------- scene 4

#[derive(Debug)]
struct EndScene<'a> {
    media: &'a RiffechoPromoMedia,
}

impl Scene for EndScene<'_> {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(R4)
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let panel = self.media.panel_still_png.href();
        let phone = self.media.mobile_still_png.href();

        let mark = 1.0;
        let head1 = rise(&frame, 0.0);
        let head2 = rise(&frame, 0.08);
        let body = 1.0;
        let cta = pop_in(&frame, 0.2, 0.95);
        let chips = appear(&frame, 0.35, 0.35);
        let devices = 1.0;
        let dy = (1.0 - smooth((t / 0.4).min(1.0))) * 18.0;
        let cta_dy = (1.0 - cta) * 16.0;
        let push = 1.0 + (t / R4) * 0.016;

        let brand_w = text_w(&mut frame, ctx, "RIFF ECHO!", DISPLAY, 54, DISPLAY_B);

        fframes::svgr!(
            <g>
                <g opacity={mark}>
                    {brand_icon(96.0, 124.0, 76.0)}
                    <g transform="rotate(-1.4 330 160)">
                        <rect x="188" y="134" width={brand_w + 12.0} height="40" rx="5" fill={YELLOW} fill-opacity="0.92" />
                        <text x="194" y="170" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="54" fill={INK}>
                            "RIFF ECHO!"
                        </text>
                    </g>
                </g>

                <g transform={format!("translate(0 {head1})")}>
                    <text x="96" y="318" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="76" fill={INK}>
                        "Một cách luyện."
                    </text>
                </g>
                <g transform={format!("translate(0 {head2})")}>
                    <text x="96" y="402" font-family={DISPLAY} font-weight={DISPLAY_B} font-size="76" fill={INK}>
                        "Hai nơi."
                    </text>
                </g>

                <text x="96" y="474" font-family={BODY} font-weight={BODY_SB} font-size="28" fill={INK_SOFT} opacity={body}>
                    "Extension Chrome và app iOS/Android —"
                </text>
                <text x="96" y="510" font-family={BODY} font-weight={BODY_SB} font-size="28" fill={INK_SOFT} opacity={body}>
                    "cùng một vòng: nghe, nói, so từng từ."
                </text>

                <g opacity={cta} transform={format!("translate(0 {cta_dy})")}>
                    <rect x="96" y="556" width="374" height="66" rx="14" fill={BLUE} />
                    <text x="283" y="598" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="24" fill={CARD}>
                        "TẢI EXTENSION"
                    </text>
                    <rect x="486" y="556" width="374" height="66" rx="14" fill={CARD} stroke={INK} stroke-width="2.5" />
                    <text x="673" y="598" text-anchor="middle" font-family={BODY} font-weight={BODY_B} font-size="22" fill={INK}>
                        "github.com/nam278/riffecho"
                    </text>
                </g>

                <g opacity={chips}>
                    {chip(96.0, 664.0, 170.0, "MIỄN PHÍ", YELLOW)}
                    {chip(282.0, 664.0, 220.0, "KHÔNG TÀI KHOẢN", CARD)}
                    {chip(518.0, 664.0, 220.0, "DỮ LIỆU TRÊN MÁY", CARD)}
                </g>

                <text x="96" y="780" font-family={BODY} font-weight={BODY_SB} font-size="21" fill={INK_SOFT} opacity={body}>
                    "Không server. Không tài khoản. Không chi phí chạy."
                </text>

                <g opacity={devices} transform={format!("translate(0 {dy}) translate(1424 500) scale({push}) translate(-1424 -500)")}>
                    {panel_frame(panel, 1120.0, 190.0, 280.0, 700.0, "clipEndPanel", None)}
                    {phone_frame(phone, 1452.0, 164.0, 320.0, 696.0, "clipEndPhone", None)}
                </g>
                <g opacity={devices}>
                    <text x="1120" y="930" font-family={BODY} font-weight={BODY_B} font-size="17" letter-spacing="2.2" fill={INK_SOFT}>
                        "SIDE PANEL"
                    </text>
                    <text x="1452" y="930" font-family={BODY} font-weight={BODY_B} font-size="17" letter-spacing="2.2" fill={INK_SOFT}>
                        "iOS · ANDROID"
                    </text>
                </g>
            </g>
        )
    }
}
