# SN Studio built from this checkout and run with nixpkgs' Electron, so no Electron download and
# no electron-builder: the app is the built `dist` and `dist-desktop` folders plus package.json.
{
  lib,
  buildNpmPackage,
  importNpmLock,
  nodejs_24,
  electron,
  makeWrapper,
  makeDesktopItem,
  copyDesktopItems,
}:

let
  packageJson = lib.importJSON ../package.json;
  appId = packageJson.desktopName;
  mimeType = "application/x-starnote-notebook";
  iconSizes = [
    16
    24
    32
    48
    64
    128
    256
    512
    1024
  ];
  src = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../package.json
      ../package-lock.json
      ../index.html
      ../vite.config.ts
      ../vite.pdfjs.ts
      ../tsconfig.json
      ../tsconfig.node.json
      ../svelte.config.js
      ../src
      ../public
      ../desktop
      ../build/icons
    ];
  };
in
buildNpmPackage {
  pname = packageJson.name;
  inherit (packageJson) version;
  inherit src;
  nodejs = nodejs_24;

  # Reads package-lock.json directly, so a dependency change needs no hash update here.
  npmDeps = importNpmLock { npmRoot = src; };
  npmConfigHook = importNpmLock.npmConfigHook;

  # Electron's install script would download its own binary; nixpkgs' Electron runs the app.
  env.ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
  dontNpmRebuild = true;

  nativeBuildInputs = [
    makeWrapper
    copyDesktopItems
  ];

  buildPhase = ''
    runHook preBuild
    npx vite build
    npx tsc -p desktop
    runHook postBuild
  '';

  desktopItems = [
    (makeDesktopItem {
      name = appId;
      desktopName = packageJson.productName;
      genericName = "Notebook studio";
      comment = packageJson.build.linux.synopsis;
      exec = "sn-studio %F";
      icon = appId;
      categories = [
        "Office"
        "Viewer"
      ];
      keywords = [
        "StarNote"
        "note"
        "notebook"
        "handwriting"
        "PDF"
      ];
      mimeTypes = [ mimeType ];
      startupWMClass = appId;
    })
  ];

  installPhase = ''
    runHook preInstall

    appDir=$out/share/sn-studio
    mkdir -p $appDir
    cp -r dist dist-desktop package.json $appDir/

    # Wayland is used when NIXOS_OZONE_WL is set, as nixpkgs' other Electron apps do.
    makeWrapper ${lib.getExe electron} $out/bin/sn-studio \
      --add-flags $appDir \
      --add-flags "\''${NIXOS_OZONE_WL:+\''${WAYLAND_DISPLAY:+--ozone-platform-hint=auto --enable-features=WaylandWindowDecorations --enable-wayland-ime=true}}"

    for size in ${toString iconSizes}; do
      install -Dm644 build/icons/''${size}x''${size}.png \
        $out/share/icons/hicolor/''${size}x''${size}/apps/${appId}.png
    done

    install -Dm644 /dev/stdin $out/share/mime/packages/${appId}.xml <<XML
    <?xml version="1.0" encoding="UTF-8"?>
    <mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
      <mime-type type="${mimeType}">
        <comment>StarNote notebook</comment>
        <sub-class-of type="application/zip"/>
        <glob pattern="*.note"/>
        <icon name="${appId}"/>
      </mime-type>
    </mime-info>
    XML

    runHook postInstall
  '';

  meta = {
    inherit (packageJson) description;
    mainProgram = "sn-studio";
    license = lib.licenses.mit;
    platforms = electron.meta.platforms;
  };
}
