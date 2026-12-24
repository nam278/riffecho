/**
 * The iOS `AppAppearance` plugin (mobile spec §8.8): the app theme
 * overrides the window trait, so the keyboard, scroll edges and safe areas
 * follow the app and not the device. Source pin, like the background-audio
 * native wiring test.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const swift = readFileSync(
  resolve(__dirname, '..', 'ios/App/App/CapacitorView.swift'),
  'utf8',
);

describe('app appearance native wiring', () => {
  it('registers the plugin from the app bridge controller', () => {
    expect(swift).toContain('AppBridgeViewController()');
    expect(swift).toMatch(
      /class AppBridgeViewController: CAPBridgeViewController/,
    );
    expect(swift).toContain('override func capacitorDidLoad()');
    // Held on the controller, which also tells it when the launch cover goes.
    expect(swift).toContain('let appAppearance = AppAppearancePlugin()');
    expect(swift).toContain('bridge?.registerPluginInstance(appAppearance)');
  });

  it('exposes AppAppearance.setStyle and rejects an unknown style', () => {
    expect(swift).toContain('jsName = "AppAppearance"');
    expect(swift).toContain('CAPPluginMethod(name: "setStyle"');
    expect(swift).toContain('case "light": style = .light');
    expect(swift).toContain('case "dark": style = .dark');
    expect(swift).toContain('case "system": style = .unspecified');
    expect(swift).toContain('call.reject(');
    expect(swift).toContain('DispatchQueue.main.async');
  });

  it('overrides the controller and the window, again once the window exists', () => {
    expect(swift).toContain('overrideUserInterfaceStyle = appearance');
    expect(swift).toContain(
      'viewIfLoaded?.window?.overrideUserInterfaceStyle = appearance',
    );
    expect(swift).toMatch(
      /override func viewDidAppear[^}]*applyAppearance\(\)/,
    );
  });
});

describe('the simulator AV1 workaround', () => {
  it('is compiled only for the simulator', () => {
    const outside = swift.replace(
      /#if targetEnvironment\(simulator\)[\s\S]*?#endif/g,
      '',
    );
    expect(swift).toContain('hideBrokenSimulatorAV1()');
    expect(swift).toContain('WKUserScript(');
    expect(outside).not.toContain('AV1');
    expect(outside).not.toContain('WKUserScript');
    expect(outside).not.toContain('import WebKit');
  });
});
