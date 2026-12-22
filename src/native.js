(function () {
  "use strict";

  const PB = (globalThis.PB = globalThis.PB || {});

  const DEFAULT_STOPS = {
    iris: ["#241748", "#5B34A6", "#131C3A"],
    lagoon: ["#0D3A58", "#0F7A7D", "#0E1D30"],
    ember: ["#4A1A14", "#B44924", "#1D1622"],
    midnight: ["#0D111A", "#0D111A", "#0D111A"],
    paper: ["#F3F1EC", "#F3F1EC", "#F3F1EC"],
  };

  const WEIGHT_MAP = {
    400: "Normal",
    500: "Medium",
    600: "SemiBold",
    700: "Bold",
  };

  const ALIGN_MAP = {
    left: "Left",
    center: "Center",
    right: "Right",
  };

  const SAFE_ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
  const HEX_RE = /^#[0-9a-fA-F]{6}$/;
  const SAFE_PATH_RE = /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,\s+\-]+$/;
  const ILLEGAL_XML_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
  const LEADING_BRACE_RE = /^\s*\{/;
  const RECORD_RED = "#EF4444";

  function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function num(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    const rounded = Math.round(n * 100) / 100;
    return String(Object.is(rounded, -0) ? 0 : rounded);
  }

  function normalizeHex(value, fallback) {
    if (typeof value === "string" && HEX_RE.test(value)) {
      return value.toUpperCase();
    }
    return fallback;
  }

  function hexWithAlpha(hex, opacity01, fallback) {
    const clean = normalizeHex(hex, fallback);
    const alpha = Math.round(clamp(opacity01, 0, 1, 1) * 255);
    if (alpha <= 0) return "Transparent";
    if (alpha >= 255) return clean;
    const aa = alpha.toString(16).padStart(2, "0").toUpperCase();
    return "#" + aa + clean.slice(1);
  }

  function hexRgb(hex) {
    const clean = normalizeHex(hex, "#000000");
    return [
      parseInt(clean.slice(1, 3), 16) / 255,
      parseInt(clean.slice(3, 5), 16) / 255,
      parseInt(clean.slice(5, 7), 16) / 255,
    ];
  }

  function luminance(hex) {
    const [r, g, b] = hexRgb(hex);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function toText(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(ILLEGAL_XML_RE, "");
  }

  function xmlAttr(value) {
    return toText(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      .replace(/\r/g, "&#xD;")
      .replace(/\n/g, "&#xA;")
      .replace(/\t/g, "&#x9;");
  }

  function xamlAttr(value) {
    const text = toText(value);
    const escaped = LEADING_BRACE_RE.test(text) ? "{}" + text : text;
    return xmlAttr(escaped);
  }

  function makeNameAllocator() {
    const used = new Set();
    return function allocate(preferred, suffix) {
      const base =
        typeof preferred === "string" && SAFE_ID_RE.test(preferred)
          ? preferred
          : "node";
      const sfx =
        typeof suffix === "string" && /^[A-Za-z0-9_]+$/.test(suffix)
          ? "_" + suffix
          : "";
      let candidate = base + sfx;
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
      let index = 2;
      while (used.has(candidate + "_" + index)) {
        index += 1;
      }
      const finalName = candidate + "_" + index;
      used.add(finalName);
      return finalName;
    };
  }

  function fontWeight(weight) {
    const key = String(Math.round(clamp(weight, 400, 700, 400)));
    return WEIGHT_MAP[key] || "Normal";
  }

  function textAlign(align) {
    return ALIGN_MAP[align] || "Left";
  }

  function pillRadius(radius, w, h) {
    const maxR = Math.max(0, Math.min(w, h) / 2);
    return clamp(radius, 0, maxR, 0);
  }

  function indent(level) {
    return "  ".repeat(level);
  }

  function visibleNodes(nodes) {
    if (!Array.isArray(nodes)) return [];
    const hiddenPanels = new Set();
    const out = [];
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (node.type === "panel" && node.hidden) {
        if (typeof node.id === "string") hiddenPanels.add(node.id);
        continue;
      }
      if (node.hidden) continue;
      if (node.parent && hiddenPanels.has(node.parent)) continue;
      out.push(node);
    }
    return out;
  }

  function resolveStops(background) {
    const key = typeof background === "string" ? background : "midnight";
    if (typeof PB.stops === "function") {
      try {
        const result = PB.stops(key);
        if (
          Array.isArray(result) &&
          result.length >= 3 &&
          result.slice(0, 3).every((c) => typeof c === "string" && HEX_RE.test(c))
        ) {
          return result.slice(0, 3).map((c) => c.toUpperCase());
        }
      } catch (_) {
        // Fall back to built-in stops below.
      }
    }
    return DEFAULT_STOPS[key] || DEFAULT_STOPS.midnight;
  }

  function renderBackgroundBrush(background, target, level) {
    const pad = indent(level);
    const stops = resolveStops(background);
    const isSolid =
      background === "midnight" ||
      background === "paper" ||
      (stops[0] === stops[1] && stops[1] === stops[2]);

    if (isSolid) {
      return `${pad}<SolidColorBrush Color="${stops[0]}" />`;
    }

    const startPoint = target === "avalonia" ? "0%,0%" : "0,0";
    const endPoint = target === "avalonia" ? "100%,100%" : "1,1";
    return [
      `${pad}<LinearGradientBrush StartPoint="${startPoint}" EndPoint="${endPoint}">`,
      `${pad}  <GradientStop Color="${stops[0]}" Offset="0" />`,
      `${pad}  <GradientStop Color="${stops[1]}" Offset="0.5" />`,
      `${pad}  <GradientStop Color="${stops[2]}" Offset="1" />`,
      `${pad}</LinearGradientBrush>`,
    ].join("\n");
  }

  function renderArtwork(background, width, height, target, level) {
    const bands = PB.ribbons(background);
    if (!bands.length) return '';
    const pad = indent(level);
    const units = target === 'wpf' ? ' MappingMode="Absolute"' : '';
    const items = [
      `${pad}<Viewbox Width="${num(width)}" Height="${num(height)}" Stretch="UniformToFill" IsHitTestVisible="False">`,
      `${pad}  <Canvas Width="720" Height="536" ClipToBounds="True">`
    ];
    for (const {axis:[x,y,x2,y2], path, stops, opacity} of bands) {
      items.push(
        `${pad}    <Path Data="${path}" Stretch="None" Opacity="${opacity}">`,
        `${pad}      <Path.Fill>`,
        `${pad}        <LinearGradientBrush${units} StartPoint="${x},${y}" EndPoint="${x2},${y2}">`,
        ...stops.map(([at,color])=>`${pad}          <GradientStop Offset="${at}" Color="${color}" />`),
        `${pad}        </LinearGradientBrush>`,
        `${pad}      </Path.Fill>`,
        `${pad}    </Path>`
      );
    }
    items.push(`${pad}  </Canvas>`, `${pad}</Viewbox>`);
    return items.join('\n');
  }

  function resolveIconPath(icon) {
    if (!icon || icon === "none" || icon === "record") return "";
    if (typeof PB.iconPath !== "function") return "";
    try {
      const path = PB.iconPath(icon);
      if (
        typeof path === "string" &&
        path.length > 0 &&
        path.length <= 4000 &&
        SAFE_PATH_RE.test(path)
      ) {
        return path.trim();
      }
    } catch (_) {
      return "";
    }
    return "";
  }

  function renderIconMarkup(icon, strokeBrush, iconSize, target, level, marginRight) {
    if (!icon || icon === "none") return "";
    const pad = indent(level);
    const marginAttr = marginRight > 0 ? ` Margin="0,0,${num(marginRight)},0"` : "";

    if (icon === "record") {
      const dotSize = Math.round(clamp(iconSize * 0.62, 8, 14, 10));
      return `${pad}<Ellipse Width="${num(dotSize)}" Height="${num(dotSize)}" Fill="${RECORD_RED}" VerticalAlignment="Center"${marginAttr} />`;
    }

    const data = resolveIconPath(icon);
    if (!data) return "";

    const capAttrs =
      target === "avalonia"
        ? `StrokeLineCap="Round" StrokeJoin="Round"`
        : `StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round"`;

    return [
      `${pad}<Viewbox Width="${num(iconSize)}" Height="${num(iconSize)}" Stretch="Uniform" VerticalAlignment="Center"${marginAttr}>`,
      `${pad}  <Canvas Width="24" Height="24">`,
      `${pad}    <Path Data="${xmlAttr(data)}" Stroke="${strokeBrush}" StrokeThickness="2" ${capAttrs} />`,
      `${pad}  </Canvas>`,
      `${pad}</Viewbox>`,
    ].join("\n");
  }

  function wpfShadowElement(shadow, level) {
    const intensity = clamp(shadow, 0, 100, 0);
    if (intensity <= 0) return "";
    const pad = indent(level);
    const blur = Math.round(6 + intensity * 0.32);
    const depth = Math.round(2 + intensity * 0.14);
    const opacity = clamp(0.1 + intensity * 0.0042, 0.08, 0.55, 0.25);
    return [
      `${pad}<Border.Effect>`,
      `${pad}  <DropShadowEffect Color="#000000" BlurRadius="${num(blur)}" ShadowDepth="${num(depth)}" Direction="270" Opacity="${num(opacity)}" />`,
      `${pad}</Border.Effect>`,
    ].join("\n");
  }

  function avaloniaBoxShadowAttr(shadow) {
    const intensity = clamp(shadow, 0, 100, 0);
    if (intensity <= 0) return "";
    const offsetY = Math.round(2 + intensity * 0.14);
    const blur = Math.round(6 + intensity * 0.32);
    const alpha = clamp(0.1 + intensity * 0.0042, 0.08, 0.55, 0.25);
    const color = hexWithAlpha("#000000", alpha, "#000000");
    return ` BoxShadow="0 ${num(offsetY)} ${num(blur)} 0 ${color}"`;
  }

  function baseMetrics(node) {
    const x = clamp(node.x, -4800, 4800, 0);
    const y = clamp(node.y, -4800, 4800, 0);
    const w = clamp(node.w, 0, 2400, 0);
    const h = clamp(node.h, 0, 2400, 0);
    const opacity = clamp(node.opacity, 0, 100, 100) / 100;
    const borderOpacity = clamp(node.borderOpacity, 0, 100, 100) / 100;
    const borderWidth = clamp(node.border, 0, 4, 0);
    const blur = clamp(node.blur, 0, 48, 0);
    const shadow = clamp(node.shadow, 0, 100, 0);
    const radius = pillRadius(node.radius, w, h);
    const metrics = PB.controlMetrics(node);
    const size = clamp(metrics.size, 10, 80, 14);
    const weight = fontWeight(node.weight);
    const align = textAlign(node.align);
    const fillHex = normalizeHex(node.fill, "#1E293B");
    const colorHex = normalizeHex(node.color, "#F8FAFC");
    const borderHex = normalizeHex(node.borderColor, "#FFFFFF");
    const bgBrush = hexWithAlpha(fillHex, opacity, "#1E293B");
    const fgBrush = hexWithAlpha(colorHex, 1, "#F8FAFC");
    const borderBrush =
      borderWidth > 0 && borderOpacity > 0
        ? hexWithAlpha(borderHex, borderOpacity, "#FFFFFF")
        : "Transparent";
    const effectiveBorder = borderWidth > 0 && borderOpacity > 0 ? borderWidth : 0;

    return {
      x,
      y,
      w,
      h,
      opacity,
      borderOpacity,
      borderWidth: effectiveBorder,
      blur,
      shadow,
      radius,
      size,
      gap: metrics.gap,
      pad: metrics.pad,
      iconSpace: metrics.iconSpace,
      weight,
      align,
      fillHex,
      colorHex,
      borderHex,
      bgBrush,
      fgBrush,
      borderBrush,
    };
  }

  function renderPanel(node, target, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const lines = [];

    if (m.blur > 0) {
      lines.push(
        `${pad}<!-- Panel backdrop blur (${num(m.blur)}px) approximated with translucent fill -->`
      );
    }

    const boxShadow = target === "avalonia" ? avaloniaBoxShadowAttr(m.shadow) : "";
    const hasWpfShadow = target === "wpf" && m.shadow > 0;
    const attrs =
      `x:Name="${name}" Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" ` +
      `Width="${num(m.w)}" Height="${num(m.h)}" ` +
      `Background="${m.bgBrush}" BorderBrush="${m.borderBrush}" ` +
      `BorderThickness="${num(m.borderWidth)}" CornerRadius="${num(m.radius)}"` +
      boxShadow;

    if (hasWpfShadow) {
      lines.push(`${pad}<Border ${attrs}>`);
      lines.push(wpfShadowElement(m.shadow, level + 1));
      lines.push(`${pad}</Border>`);
    } else {
      lines.push(`${pad}<Border ${attrs} />`);
    }
    return lines.join("\n");
  }

  // A horizontal StackPanel measures children at infinite width. Reserve the
  // icon's natural size and give the label only the remaining space.
  function labelGrid(target, pad, attributes) {
    const open = `${pad}<Grid ClipToBounds="True" ${attributes}`;
    if (target === "avalonia") return [`${open} ColumnDefinitions="Auto,*">`];
    return [
      `${open}>`,
      `${pad}  <Grid.ColumnDefinitions>`,
      `${pad}    <ColumnDefinition Width="Auto" />`,
      `${pad}    <ColumnDefinition Width="*" />`,
      `${pad}  </Grid.ColumnDefinitions>`,
    ];
  }

  const singleLine = 'TextWrapping="NoWrap" TextTrimming="CharacterEllipsis"';

  function renderText(node, target, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const labelText = toText(node.text);
    const text = xamlAttr(labelText);
    const hasBox = m.opacity > 0 || m.borderWidth > 0 || m.shadow > 0;
    const iconGap = labelText.length > 0 ? Math.min(m.gap, Math.round(clamp(m.size * 0.4, 8, 12, 10))) : 0;
    const iconSize = Math.min(m.iconSpace, Math.round(clamp(m.size * 1.15, 10, 34, 18)));
    const iconMarkup = renderIconMarkup(node.icon, m.fgBrush, iconSize, target, level + 2, iconGap);
    const a11yAttr =
      !labelText && toText(node.name)
        ? ` AutomationProperties.Name="${xamlAttr(toText(node.name))}"`
        : "";
    const marginAttr = hasBox ? ` Margin="8,0"` : "";
    // A first glyph and ellipsis can be wider than the remaining column in WPF.
    // Measure normally and scale only a label that really overflows its slot.
    const room = m.w - (iconMarkup ? iconSize + iconGap : 0) - (hasBox ? 16 + 2 * m.borderWidth : 0);
    const compact = target === "wpf" && labelText && room < 2.5 * m.size;
    const slot = iconMarkup ? ' Grid.Column="1"' : marginAttr;
    const placement = compact ? ` MaxWidth="${num(2.5 * m.size)}"` : slot;
    const textBlock = `<TextBlock${placement} x:Name="${name}" Text="${text}" Foreground="${m.fgBrush}" FontSize="${num(m.size)}" FontWeight="${m.weight}" TextAlignment="${m.align}" ${singleLine} VerticalAlignment="Center"${a11yAttr} />`;
    const label = compact
      ? `<Viewbox${slot} StretchDirection="DownOnly" HorizontalAlignment="${m.align}" VerticalAlignment="Center">${textBlock}</Viewbox>`
      : textBlock;
    const content = iconMarkup ? [
      ...labelGrid(target, pad + "  ", `HorizontalAlignment="${m.align}" VerticalAlignment="Center"${marginAttr}`),
      iconMarkup,
      `${pad}    ${label}`,
      `${pad}  </Grid>`,
    ] : [`${pad}  ${label}`];

    if (!hasBox) {
      return [
        `${pad}<Border Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}" Background="Transparent">`,
        ...content,
        `${pad}</Border>`,
      ].join("\n");
    }

    const boxShadow = target === "avalonia" ? avaloniaBoxShadowAttr(m.shadow) : "";
    const lines = [
      `${pad}<Border Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}" Background="${m.bgBrush}" BorderBrush="${m.borderBrush}" BorderThickness="${num(m.borderWidth)}" CornerRadius="${num(m.radius)}"${boxShadow}>`,
    ];
    if (target === "wpf" && m.shadow > 0) {
      lines.push(wpfShadowElement(m.shadow, level + 1));
    }
    lines.push(...content);
    lines.push(`${pad}</Border>`);
    return lines.join("\n");
  }

  function renderButtonShadowBackdrop(m, target, level) {
    if (m.shadow <= 0 || m.opacity <= 0) return "";
    if (target !== "avalonia") return "";
    const pad = indent(level);
    return `${pad}<Border Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}" Background="Transparent" CornerRadius="${num(m.radius)}" IsHitTestVisible="False"${avaloniaBoxShadowAttr(m.shadow)} />`;
  }

  function renderWpfButton(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const offLabel = toText(node.text || node.name);
    const onLabel = toText(node.altText);
    const isChecked = node.on === true;
    const tag = "ToggleButton";
    const iconSize = Math.round(clamp(m.size * 1.15, 14, 24, 16));
    const iconMarkup = renderIconMarkup(
      node.icon,
      m.fgBrush,
      iconSize,
      "wpf",
      level + 5,
      8
    );
    const hoverTint = hexWithAlpha(m.colorHex, 0.09, "#000000");
    const pressedTint = hexWithAlpha(m.colorHex, 0.16, "#000000");
    const checkedTint = hexWithAlpha(m.colorHex, 0.12, "#000000");
    const padX = m.pad;
    const lines = [];

    const a11y = offLabel;
    const checkedAttr = ` IsChecked="${isChecked ? "True" : "False"}"`;

    lines.push(
      `${pad}<${tag} x:Name="${name}" Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" ` +
        `Width="${num(m.w)}" Height="${num(m.h)}" Background="${m.bgBrush}" ` +
        `Foreground="${m.fgBrush}" BorderBrush="${m.borderBrush}" ` +
        `BorderThickness="${num(m.borderWidth)}" FontSize="${num(m.size)}" ` +
        `FontWeight="${m.weight}" HorizontalContentAlignment="${m.align}" ` +
        `VerticalContentAlignment="Center" Padding="${num(padX)},0" Cursor="Hand" ` +
        `AutomationProperties.Name="${xamlAttr(a11y)}"${checkedAttr}>`
    );
    lines.push(`${pad}  <${tag}.Template>`);
    lines.push(`${pad}    <ControlTemplate TargetType="${tag}">`);
    lines.push(`${pad}      <Grid x:Name="Root">`);
    if (m.shadow > 0 && m.opacity > 0) {
      lines.push(
        `${pad}        <Border Background="{TemplateBinding Background}" CornerRadius="${num(m.radius)}" IsHitTestVisible="False">`
      );
      lines.push(wpfShadowElement(m.shadow, level + 5));
      lines.push(`${pad}        </Border>`);
      lines.push(
        `${pad}        <Border x:Name="Chrome" Background="Transparent" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="${num(m.radius)}" />`
      );
    } else {
      lines.push(
        `${pad}        <Border x:Name="Chrome" Background="{TemplateBinding Background}" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="${num(m.radius)}" />`
      );
    }
    lines.push(
      `${pad}        <Border x:Name="StateOverlay" Background="Transparent" CornerRadius="${num(m.radius)}" IsHitTestVisible="False" />`
    );
    lines.push(
      ...labelGrid("wpf", pad + "        ",
        'HorizontalAlignment="{TemplateBinding HorizontalContentAlignment}" VerticalAlignment="{TemplateBinding VerticalContentAlignment}" Margin="{TemplateBinding Padding}"')
    );
    if (iconMarkup) lines.push(iconMarkup);

    if (onLabel.length > 0) {
      lines.push(
        `${pad}          <TextBlock Grid.Column="1" ${singleLine} x:Name="OffText" Text="${xamlAttr(offLabel)}" Foreground="{TemplateBinding Foreground}" FontSize="{TemplateBinding FontSize}" FontWeight="{TemplateBinding FontWeight}" VerticalAlignment="Center" />`
      );
      lines.push(
        `${pad}          <TextBlock Grid.Column="1" ${singleLine} x:Name="OnText" Text="${xamlAttr(onLabel)}" Foreground="{TemplateBinding Foreground}" FontSize="{TemplateBinding FontSize}" FontWeight="{TemplateBinding FontWeight}" Visibility="Collapsed" VerticalAlignment="Center" />`
      );
    } else if (offLabel.length > 0) {
      lines.push(
        `${pad}          <TextBlock Grid.Column="1" ${singleLine} Text="${xamlAttr(offLabel)}" Foreground="{TemplateBinding Foreground}" FontSize="{TemplateBinding FontSize}" FontWeight="{TemplateBinding FontWeight}" VerticalAlignment="Center" />`
      );
    }

    lines.push(`${pad}        </Grid>`);
    lines.push(`${pad}      </Grid>`);
    lines.push(`${pad}      <ControlTemplate.Triggers>`);
    lines.push(`${pad}        <Trigger Property="IsChecked" Value="True">`);
    lines.push(
      `${pad}          <Setter TargetName="StateOverlay" Property="Background" Value="${checkedTint}" />`
    );
    if (onLabel.length > 0) {
      lines.push(
        `${pad}          <Setter TargetName="OffText" Property="Visibility" Value="Collapsed" />`
      );
      lines.push(
        `${pad}          <Setter TargetName="OnText" Property="Visibility" Value="Visible" />`
      );
    }
    lines.push(`${pad}        </Trigger>`);
    lines.push(`${pad}        <Trigger Property="IsMouseOver" Value="True">`);
    lines.push(
      `${pad}          <Setter TargetName="StateOverlay" Property="Background" Value="${hoverTint}" />`
    );
    lines.push(`${pad}        </Trigger>`);
    lines.push(`${pad}        <Trigger Property="IsPressed" Value="True">`);
    lines.push(
      `${pad}          <Setter TargetName="StateOverlay" Property="Background" Value="${pressedTint}" />`
    );
    lines.push(`${pad}        </Trigger>`);
    lines.push(`${pad}        <Trigger Property="IsEnabled" Value="False">`);
    lines.push(
      `${pad}          <Setter TargetName="Root" Property="Opacity" Value="0.5" />`
    );
    lines.push(`${pad}        </Trigger>`);
    lines.push(`${pad}      </ControlTemplate.Triggers>`);
    lines.push(`${pad}    </ControlTemplate>`);
    lines.push(`${pad}  </${tag}.Template>`);
    lines.push(`${pad}</${tag}>`);
    return lines.join("\n");
  }

  function renderAvaloniaButton(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const offLabel = toText(node.text || node.name);
    const onLabel = toText(node.altText);
    const isChecked = node.on === true;
    const tag = "ToggleButton";
    const iconSize = Math.round(clamp(m.size * 1.15, 14, 24, 16));
    const iconMarkup = renderIconMarkup(
      node.icon,
      m.fgBrush,
      iconSize,
      "avalonia",
      level + 2,
      8
    );
    const padX = m.pad;
    const lines = [];

    const backdrop = renderButtonShadowBackdrop(m, "avalonia", level);
    if (backdrop) lines.push(backdrop);

    const a11y = offLabel;
    const checkedAttr = ` IsChecked="${isChecked ? "True" : "False"}"`;

    lines.push(
      `${pad}<${tag} x:Name="${name}" Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" ` +
        `Width="${num(m.w)}" Height="${num(m.h)}" Background="${m.bgBrush}" ` +
        `Foreground="${m.fgBrush}" BorderBrush="${m.borderBrush}" ` +
        `BorderThickness="${num(m.borderWidth)}" CornerRadius="${num(m.radius)}" ` +
        `FontSize="${num(m.size)}" FontWeight="${m.weight}" ` +
        `HorizontalContentAlignment="${m.align}" VerticalContentAlignment="Center" ` +
        `Padding="${num(padX)},0" Cursor="Hand" ` +
        `AutomationProperties.Name="${xamlAttr(a11y)}"${checkedAttr}>`
    );

    lines.push(`${pad}  <ToggleButton.Styles>`);
    if (onLabel.length > 0) {
      lines.push(`${pad}    <Style Selector="ToggleButton:not(:checked) TextBlock.offLabel">`);
      lines.push(`${pad}      <Setter Property="IsVisible" Value="True" />`);
      lines.push(`${pad}    </Style>`);
      lines.push(`${pad}    <Style Selector="ToggleButton:checked TextBlock.offLabel">`);
      lines.push(`${pad}      <Setter Property="IsVisible" Value="False" />`);
      lines.push(`${pad}    </Style>`);
      lines.push(`${pad}    <Style Selector="ToggleButton:not(:checked) TextBlock.onLabel">`);
      lines.push(`${pad}      <Setter Property="IsVisible" Value="False" />`);
      lines.push(`${pad}    </Style>`);
      lines.push(`${pad}    <Style Selector="ToggleButton:checked TextBlock.onLabel">`);
      lines.push(`${pad}      <Setter Property="IsVisible" Value="True" />`);
      lines.push(`${pad}    </Style>`);
    } else {
      lines.push(`${pad}    <Style Selector="ToggleButton:checked">`);
      lines.push(`${pad}      <Setter Property="Opacity" Value="0.92" />`);
      lines.push(`${pad}    </Style>`);
    }
    lines.push(`${pad}  </ToggleButton.Styles>`);

    lines.push(...labelGrid("avalonia", pad + "  ", 'VerticalAlignment="Center"'));
    if (iconMarkup) lines.push(iconMarkup);

    if (onLabel.length > 0) {
      lines.push(
        `${pad}    <TextBlock Grid.Column="1" ${singleLine} Classes="offLabel" Text="${xamlAttr(offLabel)}" Foreground="${m.fgBrush}" FontSize="${num(m.size)}" FontWeight="${m.weight}" VerticalAlignment="Center" />`
      );
      lines.push(
        `${pad}    <TextBlock Grid.Column="1" ${singleLine} Classes="onLabel" Text="${xamlAttr(onLabel)}" Foreground="${m.fgBrush}" FontSize="${num(m.size)}" FontWeight="${m.weight}" VerticalAlignment="Center" />`
      );
    } else if (offLabel.length > 0) {
      lines.push(
        `${pad}    <TextBlock Grid.Column="1" ${singleLine} Text="${xamlAttr(offLabel)}" Foreground="${m.fgBrush}" FontSize="${num(m.size)}" FontWeight="${m.weight}" VerticalAlignment="Center" />`
      );
    }

    lines.push(`${pad}  </Grid>`);
    lines.push(`${pad}</${tag}>`);
    return lines.join("\n");
  }

  // Give the percentage or toggle its own column. On narrow rows reduce
  // only the space around the label, keeping the control itself usable.
  function controlLabel(node, target, m, level) {
    const pad = indent(level);
    const toggle = node.type === "switch";
    const compact = m.w < 140;
    const iconSize = Math.round(clamp(m.size * 1.05, compact ? 12 : 14, compact ? 15 : 20, 15));
    const iconGap = compact ? 4 : toggle ? 8 : 6;
    const icon = renderIconMarkup(node.icon, m.fgBrush, iconSize, target, level + 1, iconGap);
    const space = toggle ? ` Margin="0,0,${compact ? 5 : 12},0"` : "";
    const lines = labelGrid(target, pad, `Grid.Column="0" VerticalAlignment="Center"${space}`);
    if (icon) lines.push(icon);
    lines.push(
      `${pad}  <TextBlock Grid.Column="1" Text="${xamlAttr(toText(node.text))}" Foreground="${m.fgBrush}" FontSize="${num(m.size)}" FontWeight="${m.weight}" ${singleLine} VerticalAlignment="Center" />`,
      `${pad}</Grid>`
    );
    return lines;
  }

  // Give the thumb the same 22px row as the web control. A tall fallback
  // font in the caption must not take space away from the track.
  function renderWpfSlider(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const sliderName = allocName(node.id, "slider");
    const value = Math.round(clamp(node.value, 0, 100, 0));
    const accent = m.bgBrush;
    const rail = hexWithAlpha(m.colorHex, 0.24, "#FFFFFF");
    const valueColor = hexWithAlpha(m.colorHex, 0.94, "#F8FAFC");
    const valueSize = Math.round(clamp(m.size * 0.91, 10, 80, 14));
    const thumbFill = luminance(m.fillHex) > 0.88 ? "#0F172A" : "#FFFFFF";
    const thumbBorder = hexWithAlpha(m.colorHex, 0.35, "#000000");
    const labelText = toText(node.text);
    const a11y = labelText.length > 0 ? labelText : toText(node.name);

    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}">`,
      `${pad}  <Grid.RowDefinitions>`,
      `${pad}    <RowDefinition Height="*" />`,
      `${pad}    <RowDefinition Height="22" />`,
      `${pad}  </Grid.RowDefinitions>`,
      `${pad}  <Grid Grid.Row="0" VerticalAlignment="Top">`,
      `${pad}    <Grid.ColumnDefinitions>`,
      `${pad}      <ColumnDefinition Width="*" />`,
      `${pad}      <ColumnDefinition Width="Auto" />`,
      `${pad}    </Grid.ColumnDefinitions>`,
      ...controlLabel(node, "wpf", m, level + 3),
    ];
    lines.push(
      `${pad}    <StackPanel Grid.Column="1" Orientation="Horizontal" Margin="10,0,0,0" VerticalAlignment="Center">`
    );
    lines.push(
      `${pad}      <TextBlock Text="{Binding Value, ElementName=${sliderName}, StringFormat=F0}" Foreground="${valueColor}" FontSize="${num(valueSize)}" FontWeight="Medium" VerticalAlignment="Center" />`
    );
    lines.push(
      `${pad}      <TextBlock Text="%" Foreground="${valueColor}" FontSize="${num(valueSize)}" FontWeight="Medium" VerticalAlignment="Center" />`
    );
    lines.push(`${pad}    </StackPanel>`);
    lines.push(`${pad}  </Grid>`);
    lines.push(
      `${pad}  <Slider x:Name="${sliderName}" Grid.Row="1" Minimum="0" Maximum="100" Value="${num(value)}" IsSnapToTickEnabled="True" TickFrequency="1" Orientation="Horizontal" VerticalAlignment="Center" Cursor="Hand" AutomationProperties.Name="${xamlAttr(a11y)}">`
    );
    lines.push(`${pad}    <Slider.Template>`);
    lines.push(`${pad}      <ControlTemplate TargetType="Slider">`);
    lines.push(`${pad}        <Grid Background="Transparent" MinHeight="20">`);
    lines.push(
      `${pad}          <Border Height="6" CornerRadius="3" Background="${rail}" VerticalAlignment="Center" />`
    );
    lines.push(`${pad}          <Track x:Name="PART_Track" VerticalAlignment="Center">`);
    lines.push(`${pad}            <Track.DecreaseRepeatButton>`);
    lines.push(
      `${pad}              <RepeatButton Command="{x:Static Slider.DecreaseLarge}" Focusable="False" IsTabStop="False">`
    );
    lines.push(`${pad}                <RepeatButton.Template>`);
    lines.push(`${pad}                  <ControlTemplate TargetType="RepeatButton">`);
    lines.push(
      `${pad}                    <Border Height="6" CornerRadius="3" Background="${accent}" />`
    );
    lines.push(`${pad}                  </ControlTemplate>`);
    lines.push(`${pad}                </RepeatButton.Template>`);
    lines.push(`${pad}              </RepeatButton>`);
    lines.push(`${pad}            </Track.DecreaseRepeatButton>`);
    lines.push(`${pad}            <Track.IncreaseRepeatButton>`);
    lines.push(
      `${pad}              <RepeatButton Command="{x:Static Slider.IncreaseLarge}" Focusable="False" IsTabStop="False">`
    );
    lines.push(`${pad}                <RepeatButton.Template>`);
    lines.push(`${pad}                  <ControlTemplate TargetType="RepeatButton">`);
    lines.push(`${pad}                    <Border Height="6" Background="Transparent" />`
    );
    lines.push(`${pad}                  </ControlTemplate>`);
    lines.push(`${pad}                </RepeatButton.Template>`);
    lines.push(`${pad}              </RepeatButton>`);
    lines.push(`${pad}            </Track.IncreaseRepeatButton>`);
    lines.push(`${pad}            <Track.Thumb>`);
    lines.push(`${pad}              <Thumb Width="16" Height="16" Focusable="False">`);
    lines.push(`${pad}                <Thumb.Template>`);
    lines.push(`${pad}                  <ControlTemplate TargetType="Thumb">`);
    lines.push(
      `${pad}                    <Border Width="16" Height="16" CornerRadius="8" Background="${thumbFill}" BorderBrush="${thumbBorder}" BorderThickness="1" />`
    );
    lines.push(`${pad}                  </ControlTemplate>`);
    lines.push(`${pad}                </Thumb.Template>`);
    lines.push(`${pad}              </Thumb>`);
    lines.push(`${pad}            </Track.Thumb>`);
    lines.push(`${pad}          </Track>`);
    lines.push(`${pad}        </Grid>`);
    lines.push(`${pad}      </ControlTemplate>`);
    lines.push(`${pad}    </Slider.Template>`);
    lines.push(`${pad}  </Slider>`);
    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderAvaloniaSlider(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const sliderName = allocName(node.id, "slider");
    const value = Math.round(clamp(node.value, 0, 100, 0));
    const accent = m.bgBrush;
    const rail = hexWithAlpha(m.colorHex, 0.24, "#FFFFFF");
    const valueColor = hexWithAlpha(m.colorHex, 0.94, "#F8FAFC");
    const valueSize = Math.round(clamp(m.size * 0.91, 10, 80, 14));
    const thumbFill =
      luminance(m.fillHex) > 0.88
        ? "#0F172A"
        : luminance(m.colorHex) < 0.45
          ? m.fillHex
          : "#FFFFFF";
    const labelText = toText(node.text);
    const a11y = labelText.length > 0 ? labelText : toText(node.name);

    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}" RowDefinitions="*,22">`,
      `${pad}  <Grid Grid.Row="0" ColumnDefinitions="*,Auto" VerticalAlignment="Top">`,
      ...controlLabel(node, "avalonia", m, level + 3),
    ];
    lines.push(
      `${pad}    <StackPanel Grid.Column="1" Orientation="Horizontal" Margin="10,0,0,0" VerticalAlignment="Center">`
    );
    lines.push(
      `${pad}      <TextBlock x:CompileBindings="False" Text="{Binding Value, ElementName=${sliderName}, StringFormat=F0}" Foreground="${valueColor}" FontSize="${num(valueSize)}" FontWeight="Medium" VerticalAlignment="Center" />`
    );
    lines.push(
      `${pad}      <TextBlock Text="%" Foreground="${valueColor}" FontSize="${num(valueSize)}" FontWeight="Medium" VerticalAlignment="Center" />`
    );
    lines.push(`${pad}    </StackPanel>`);
    lines.push(`${pad}  </Grid>`);
    // The Fluent template reserves more space above its track than below.
    // Keep the thumb in its row and clip the surplus hit area.
    lines.push(`${pad}  <Border Grid.Row="1" ClipToBounds="True">`);
    lines.push(
      `${pad}    <Slider x:Name="${sliderName}" Minimum="0" Maximum="100" Value="${num(value)}" IsSnapToTickEnabled="True" TickFrequency="1" Orientation="Horizontal" Margin="0,-15,0,-1" VerticalAlignment="Center" Cursor="Hand" AutomationProperties.Name="${xamlAttr(a11y)}">`
    );
    lines.push(`${pad}      <Slider.Resources>`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackValueFill" Color="${accent}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackValueFillPointerOver" Color="${accent}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackValueFillPressed" Color="${accent}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackFill" Color="${rail}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackFillPointerOver" Color="${rail}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderTrackFillPressed" Color="${rail}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderThumbBackground" Color="${thumbFill}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderThumbBackgroundPointerOver" Color="${thumbFill}" />`);
    lines.push(`${pad}        <SolidColorBrush x:Key="SliderThumbBackgroundPressed" Color="${thumbFill}" />`);
    lines.push(`${pad}      </Slider.Resources>`);
    lines.push(`${pad}    </Slider>`);
    lines.push(`${pad}  </Border>`);
    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderWpfSwitch(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const switchName = allocName(node.id);
    const isOn = node.on === true;
    const onTrack = m.bgBrush;
    const offTrack = hexWithAlpha(m.colorHex, 0.25, "#FFFFFF");
    const onThumb = luminance(m.fillHex) > 0.85 ? "#0F172A" : "#FFFFFF";
    const labelText = toText(node.text);
    const a11y = labelText.length > 0 ? labelText : toText(node.name);

    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}">`,
      `${pad}  <Grid.ColumnDefinitions>`,
      `${pad}    <ColumnDefinition Width="*" />`,
      `${pad}    <ColumnDefinition Width="Auto" />`,
      `${pad}  </Grid.ColumnDefinitions>`,
      ...controlLabel(node, "wpf", m, level + 2),
    ];
    lines.push(
      `${pad}  <CheckBox x:Name="${switchName}" Grid.Column="1" IsChecked="${isOn ? "True" : "False"}" VerticalAlignment="Center" Cursor="Hand" AutomationProperties.Name="${xamlAttr(a11y)}">`
    );
    lines.push(`${pad}    <CheckBox.Template>`);
    lines.push(`${pad}      <ControlTemplate TargetType="CheckBox">`);
    lines.push(
      `${pad}        <Border x:Name="SwitchTrack" Width="44" Height="24" CornerRadius="12" Background="${offTrack}" VerticalAlignment="Center">`
    );
    lines.push(
      `${pad}          <Border x:Name="SwitchThumb" Width="18" Height="18" CornerRadius="9" Background="#FFFFFF" HorizontalAlignment="Left" VerticalAlignment="Center" Margin="3,0,3,0" />`
    );
    lines.push(`${pad}        </Border>`);
    lines.push(`${pad}        <ControlTemplate.Triggers>`);
    lines.push(`${pad}          <Trigger Property="IsChecked" Value="True">`);
    lines.push(
      `${pad}            <Setter TargetName="SwitchTrack" Property="Background" Value="${onTrack}" />`
    );
    lines.push(
      `${pad}            <Setter TargetName="SwitchThumb" Property="HorizontalAlignment" Value="Right" />`
    );
    lines.push(
      `${pad}            <Setter TargetName="SwitchThumb" Property="Background" Value="${onThumb}" />`
    );
    lines.push(`${pad}          </Trigger>`);
    lines.push(`${pad}          <Trigger Property="IsEnabled" Value="False">`);
    lines.push(
      `${pad}            <Setter TargetName="SwitchTrack" Property="Opacity" Value="0.5" />`
    );
    lines.push(`${pad}          </Trigger>`);
    lines.push(`${pad}        </ControlTemplate.Triggers>`);
    lines.push(`${pad}      </ControlTemplate>`);
    lines.push(`${pad}    </CheckBox.Template>`);
    lines.push(`${pad}  </CheckBox>`);
    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderAvaloniaSwitch(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const switchName = allocName(node.id);
    const isOn = node.on === true;
    const onTrack = m.bgBrush;
    const offTrack = hexWithAlpha(m.colorHex, 0.25, "#FFFFFF");
    const onThumb = luminance(m.fillHex) > 0.85 ? "#0F172A" : "#FFFFFF";
    const labelText = toText(node.text);
    const a11y = labelText.length > 0 ? labelText : toText(node.name);
    const compactWidth = m.w < 140 ? ' MinWidth="0" Width="44"' : "";

    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}" ColumnDefinitions="*,Auto">`,
      ...controlLabel(node, "avalonia", m, level + 2),
    ];
    lines.push(
      `${pad}  <ToggleSwitch x:Name="${switchName}" Grid.Column="1"${compactWidth} IsChecked="${isOn ? "True" : "False"}" OnContent="" OffContent="" Padding="0" VerticalAlignment="Center" HorizontalAlignment="Right" Cursor="Hand" AutomationProperties.Name="${xamlAttr(a11y)}">`
    );
    lines.push(`${pad}    <ToggleSwitch.Resources>`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOn" Color="${onTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOnPointerOver" Color="${onTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOnPressed" Color="${onTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOff" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOffPointerOver" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchFillOffPressed" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchStrokeOff" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchStrokeOffPointerOver" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchStrokeOffPressed" Color="${offTrack}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOn" Color="${onThumb}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOnPointerOver" Color="${onThumb}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOnPressed" Color="${onThumb}" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOff" Color="#FFFFFF" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOffPointerOver" Color="#FFFFFF" />`);
    lines.push(`${pad}      <SolidColorBrush x:Key="ToggleSwitchKnobFillOffPressed" Color="#FFFFFF" />`);
    lines.push(`${pad}    </ToggleSwitch.Resources>`);
    lines.push(`${pad}  </ToggleSwitch>`);
    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderWpfInput(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const text = xamlAttr(node.text);
    const placeholder = toText(node.altText);
    const placeholderColor = hexWithAlpha(m.colorHex, 0.69, "#94A3B8");
    const a11y = toText(node.name) || placeholder || toText(node.text);
    const iconSize = Math.round(clamp(m.size * 1.1, 14, 20, 16));
    const iconMarkup = renderIconMarkup(node.icon, placeholderColor, iconSize, "wpf", level + 2, 0);
    const padLeft = iconMarkup ? iconSize + 20 : 12;
    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}">`,
      `${pad}  <TextBox x:Name="${name}" Text="${text}" Foreground="${m.fgBrush}" CaretBrush="${m.fgBrush}" Background="${m.bgBrush}" BorderBrush="${m.borderBrush}" BorderThickness="${num(m.borderWidth)}" FontSize="${num(m.size)}" FontWeight="${m.weight}" TextAlignment="${m.align}" Padding="${num(padLeft)},0,12,0" VerticalContentAlignment="Center" AutomationProperties.Name="${xamlAttr(a11y)}">`,
      `${pad}    <TextBox.Template>`,
      `${pad}      <ControlTemplate TargetType="TextBox">`,
      `${pad}        <Grid>`,
      ...(m.shadow > 0 && m.opacity > 0
        ? [
            `${pad}          <Border Background="{TemplateBinding Background}" CornerRadius="${num(m.radius)}" IsHitTestVisible="False">`,
            wpfShadowElement(m.shadow, level + 6),
            `${pad}          </Border>`,
            `${pad}          <Border Background="Transparent" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="${num(m.radius)}">`,
          ]
        : [
            `${pad}          <Border Background="{TemplateBinding Background}" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="${num(m.radius)}">`,
          ]),
      `${pad}            <ScrollViewer x:Name="PART_ContentHost" Focusable="False" HorizontalScrollBarVisibility="Hidden" VerticalScrollBarVisibility="Hidden" VerticalAlignment="{TemplateBinding VerticalContentAlignment}" Margin="{TemplateBinding Padding}" />`,
      `${pad}          </Border>`,
      `${pad}        </Grid>`,
      `${pad}      </ControlTemplate>`,
      `${pad}    </TextBox.Template>`,
      `${pad}  </TextBox>`,
    ];

    if (iconMarkup) {
      lines.push(
        `${pad}  <Border Margin="12,0,0,0" HorizontalAlignment="Left" VerticalAlignment="Center" IsHitTestVisible="False">`
      );
      lines.push(iconMarkup);
      lines.push(`${pad}  </Border>`);
    }

    if (placeholder.length > 0) {
      lines.push(
        `${pad}  <TextBlock Text="${xamlAttr(placeholder)}" Foreground="${placeholderColor}" FontSize="${num(m.size)}" FontWeight="${m.weight}" TextAlignment="${m.align}" Margin="${num(padLeft)},0,12,0" VerticalAlignment="Center" IsHitTestVisible="False" TextTrimming="CharacterEllipsis">`
      );
      lines.push(`${pad}    <TextBlock.Style>`);
      lines.push(`${pad}      <Style TargetType="TextBlock">`);
      lines.push(`${pad}        <Setter Property="Visibility" Value="Collapsed" />`);
      lines.push(`${pad}        <Style.Triggers>`);
      lines.push(
        `${pad}          <DataTrigger Binding="{Binding Text, ElementName=${name}}" Value="">`
      );
      lines.push(`${pad}            <Setter Property="Visibility" Value="Visible" />`);
      lines.push(`${pad}          </DataTrigger>`);
      lines.push(`${pad}        </Style.Triggers>`);
      lines.push(`${pad}      </Style>`);
      lines.push(`${pad}    </TextBlock.Style>`);
      lines.push(`${pad}  </TextBlock>`);
    }

    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderAvaloniaInput(node, allocName, level) {
    const pad = indent(level);
    const m = baseMetrics(node);
    const name = allocName(node.id);
    const text = xamlAttr(node.text);
    const placeholder = toText(node.altText);
    const placeholderColor = hexWithAlpha(m.colorHex, 0.69, "#94A3B8");
    const a11y = toText(node.name) || placeholder || toText(node.text);
    const iconSize = Math.round(clamp(m.size * 1.1, 14, 20, 16));
    const iconMarkup = renderIconMarkup(node.icon, placeholderColor, iconSize, "avalonia", level + 2, 0);
    const padLeft = iconMarkup ? iconSize + 20 : 12;
    const placeholderAttrs =
      placeholder.length > 0
        ? ` PlaceholderText="${xamlAttr(placeholder)}" PlaceholderForeground="${placeholderColor}"`
        : "";
    const boxShadow = avaloniaBoxShadowAttr(m.shadow);

    const lines = [
      `${pad}<Grid Canvas.Left="${num(m.x)}" Canvas.Top="${num(m.y)}" Width="${num(m.w)}" Height="${num(m.h)}">`,
    ];
    if (boxShadow) {
      lines.push(
        `${pad}  <Border Background="Transparent" CornerRadius="${num(m.radius)}" IsHitTestVisible="False"${boxShadow} />`
      );
    }
    const textBoxAttrs =
      `x:Name="${name}" Text="${text}" MinHeight="0"${placeholderAttrs} Foreground="${m.fgBrush}" CaretBrush="${m.fgBrush}" ` +
      `Background="${m.bgBrush}" BorderBrush="${m.borderBrush}" BorderThickness="${num(m.borderWidth)}" ` +
      `CornerRadius="${num(m.radius)}" FontSize="${num(m.size)}" FontWeight="${m.weight}" ` +
      `TextAlignment="${m.align}" Padding="${num(padLeft)},0,12,0" VerticalContentAlignment="Center" ` +
      `AutomationProperties.Name="${xamlAttr(a11y)}"`;
    if (placeholder.length > 0) {
      lines.push(`${pad}  <TextBox ${textBoxAttrs}>`);
      lines.push(`${pad}    <TextBox.Resources>`);
      lines.push(`${pad}      <x:Double x:Key="TextControlPlaceholderOpacity">1</x:Double>`);
      lines.push(
        `${pad}      <SolidColorBrush x:Key="TextControlPlaceholderForeground" Color="${placeholderColor}" />`
      );
      lines.push(
        `${pad}      <SolidColorBrush x:Key="TextControlPlaceholderForegroundPointerOver" Color="${placeholderColor}" />`
      );
      lines.push(
        `${pad}      <SolidColorBrush x:Key="TextControlPlaceholderForegroundFocused" Color="${placeholderColor}" />`
      );
      lines.push(`${pad}    </TextBox.Resources>`);
      lines.push(`${pad}  </TextBox>`);
    } else {
      lines.push(`${pad}  <TextBox ${textBoxAttrs} />`);
    }
    if (iconMarkup) {
      lines.push(
        `${pad}  <Border Margin="12,0,0,0" HorizontalAlignment="Left" VerticalAlignment="Center" IsHitTestVisible="False">`
      );
      lines.push(iconMarkup);
      lines.push(`${pad}  </Border>`);
    }
    lines.push(`${pad}</Grid>`);
    return lines.join("\n");
  }

  function renderNode(node, target, allocName, level) {
    switch (node.type) {
      case "panel":
        return renderPanel(node, target, allocName, level);
      case "text":
        return renderText(node, target, allocName, level);
      case "button":
        return target === "avalonia"
          ? renderAvaloniaButton(node, allocName, level)
          : renderWpfButton(node, allocName, level);
      case "slider":
        return target === "avalonia"
          ? renderAvaloniaSlider(node, allocName, level)
          : renderWpfSlider(node, allocName, level);
      case "switch":
        return target === "avalonia"
          ? renderAvaloniaSwitch(node, allocName, level)
          : renderWpfSwitch(node, allocName, level);
      case "input":
        return target === "avalonia"
          ? renderAvaloniaInput(node, allocName, level)
          : renderWpfInput(node, allocName, level);
      default:
        return "";
    }
  }

  function nativeExport(doc, target) {
    if (target !== "wpf" && target !== "avalonia") {
      throw new Error(`Unsupported native export target: ${String(target)}`);
    }
    if (!doc || typeof doc !== "object") {
      throw new TypeError("Document must be an object");
    }

    const width = clamp(doc.width, 240, 2400, 1280);
    const height = clamp(doc.height, 240, 2400, 720);
    const xmlns =
      target === "avalonia"
        ? "https://github.com/avaloniaui"
        : "http://schemas.microsoft.com/winfx/2006/xaml/presentation";

    const allocName = makeNameAllocator();
    const nodes = visibleNodes(doc.nodes);
    const lines = [
      `<Viewbox xmlns="${xmlns}"`,
      `         xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"`,
      `         Stretch="Uniform">`,
      `  <Canvas Width="${num(width)}" Height="${num(height)}" ClipToBounds="True">`,
      `    <Canvas.Background>`,
      renderBackgroundBrush(doc.background, target, 3),
      `    </Canvas.Background>`,
    ];

    const artwork = renderArtwork(doc.background, width, height, target, 2);
    if (artwork) lines.push(artwork);
    for (const node of nodes) {
      const rendered = renderNode(node, target, allocName, 2);
      if (rendered) lines.push(rendered);
    }

    lines.push(`  </Canvas>`);
    lines.push(`</Viewbox>`);
    lines.push("");
    return lines.join("\n");
  }

  PB.nativeExport = nativeExport;
})();
