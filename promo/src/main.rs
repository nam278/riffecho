#[cfg(all(
    not(test),
    feature = "dynamic-linking",
    any(target_os = "macos", target_os = "linux"), not(target_feature = "crt-static"),
))]
use fframes_dylib as _;
use fframes::{CombinedMediaProvider, EncoderOptions, MediaDirectory, MediaProvider, RenderOptions, StaticMediaProvider, cli};
use fframes_skia_renderer::{
    SkiaFFramesRenderer, SkiaPipelineConcurrencyPolicy, SkiaPipelineConfig,
    metal::SkiaMetalCtx,
};
use riffecho_promo::full::FullPromo;
use riffecho_promo::real::{RealMedia, RealPromoVideo};
use riffecho_promo::{RiffechoPromoMedia, RiffechoPromoVideo, HEIGHT, WIDTH};
use fframes::cli::clap; // the derive below expands to `clap::...`
use std::process::ExitCode;

/// Flags of this video next to the standard ones of `fframes::cli` (render, frame, strip,
/// inspect, audio, ...). Run `cargo run --release -- --help`.
#[derive(Debug, clap::Args)]
struct VideoArgs {
    #[arg(long, default_value = "RiffEcho", global = true)]
    title: String,
}

fn main() -> ExitCode {
    let args = cli::parse::<VideoArgs>();
    let media = RiffechoPromoMedia::prepare().expect("media");
    // Three cuts live in this crate; the newest one is the default.
    match std::env::var("RIFF_CUT").as_deref() {
        Err(_) | Ok("full") => {
            let clips = MediaDirectory::read_folder("video/full").expect("video/full");
            let clips = clips.process_media_source().expect("clips");
            let all = CombinedMediaProvider::from([&media as &dyn MediaProvider, &clips]);
            run(&FullPromo::new(&media), &all, args)
        }
        Ok("real") => {
            let clips = RealMedia::new(&media, "video/panel.mp4");
            run(&RealPromoVideo::new(&media), &clips, args)
        }
        Ok("drawn") => run(&RiffechoPromoVideo::new(&media), &media, args),
        Ok(other) => {
            eprintln!("RIFF_CUT={other} is not a cut: use full, real or drawn");
            ExitCode::FAILURE
        }
    }
}

fn run<'m, V: fframes::Video + Send + Sync, M: MediaProvider<'m>>(
    video: &V,
    media: &'m M,
    args: cli::Cli<VideoArgs>,
) -> ExitCode {
    let gpu = SkiaMetalCtx::new(WIDTH, HEIGHT).expect("GPU context");

    cli::new(
        video,
        RenderOptions {
            media: Some(media),
            video_encoder_options: EncoderOptions {
                preferred_encoder: Some("libx264"),
                codec_params: Some(&[("crf", "20"), ("preset", "medium"), ("tune", "animation")]),
                ..Default::default()
            },
            ..Default::default()
        },
    )
    .args(args)
    // Frame previews (frame, strip, onion) render with the same Skia backend.
    .backend(
        SkiaFFramesRenderer::new_metal(
            &gpu,
            SkiaPipelineConfig {
                concurrency_policy: SkiaPipelineConcurrencyPolicy::MaxPerformance,
                ..Default::default()
            },
        )
        .expect("skia renderer"),
    )
    // `preview` opens the real-time GPU player.
    .preview(fframes_native_player::cli_preview)
    .run()
}
