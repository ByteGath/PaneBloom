using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Xml;
#if WINDOWS
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using ViewElement = System.Windows.FrameworkElement;
using Ellipse = System.Windows.Shapes.Ellipse;
#else
using Avalonia;
using Avalonia.VisualTree;
using ViewElement = Avalonia.Controls.Control;
using Ellipse = Avalonia.Controls.Shapes.Ellipse;
using Avalonia.Controls;
using Avalonia.Controls.Primitives;
using Avalonia.LogicalTree;
#endif

// Only load fixtures made by scripts/desktop-check.mjs. XAML is executable markup.
internal static class Probe
{
    public static string ReadXml(string path)
    {
        string text = File.ReadAllText(path);
        using var reader = XmlReader.Create(new StringReader(text), new XmlReaderSettings {
            DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 4_000_000
        });
        while (reader.Read()) { }
        return text;
    }

    public static void Verify(Viewbox view, string fixture)
    {
        using var file = JsonDocument.Parse(File.ReadAllText(fixture));
        var data = file.RootElement;
        if (view.Child is not Canvas frame ||
            frame.Width != data.GetProperty("width").GetInt32() ||
            frame.Height != data.GetProperty("height").GetInt32() ||
            !(view.DesiredSize.Width > 0 && view.DesiredSize.Height > 0))
            throw new InvalidDataException("Artboard dimensions changed.");

        var nodes = data.GetProperty("nodes").EnumerateArray().ToArray();
        var children = Walk(view).ToList();
        var sliders = children.OfType<Slider>().ToArray();
        var toggles = children.OfType<ToggleButton>().ToArray();
        var inputs = children.OfType<TextBox>().ToArray();
        var labels = children.OfType<TextBlock>().ToArray();
        var renderedText = Rendered(frame).OfType<TextBlock>().ToArray();
        int i = 0, j = 0, k = 0;
        foreach (var n in nodes)
        {
            var type = n.GetProperty("type").GetString();
            if (type is "text" or "button" or "switch" or "slider")
                CheckLabel(frame, renderedText, n, type, type == "switch" ? toggles[j] : null);
            switch (type)
            {
                case "slider":
                    var s = sliders[i++];
                    CheckThumb(frame, s, n);
                    double start = n.GetProperty("value").GetInt32();
                    if (s.Minimum != 0 || s.Maximum != 100 || s.Value != start) Fail(n);
                    s.Value = start >= 50 ? 13 : 76;
                    if (s.Value == start) Fail(n);
                    s.Value = start;
                    break;
                case "switch":
                case "button":
                    var b = toggles[j++];
                    var on = n.GetProperty("on").GetBoolean();
                    if (b.IsChecked != on) Fail(n);
                    b.IsChecked = !on;
                    if (b.IsChecked != !on) Fail(n);
                    b.IsChecked = on;
                    break;
                case "input":
                    var t = inputs[k++];
                    string value = n.GetProperty("text").GetString()!;
                    // Input icons are hidden in Preview, even on imported designs.
                    if ((t.Text ?? "") != value || t.Padding.Left != 12 || t.Padding.Right != 12) Fail(n);
                    t.Text = value + " edited";
                    if (t.Text != value + " edited") Fail(n);
                    t.Text = value;
                    break;
                case "text":
                    if (!labels.Any(l => l.Text == n.GetProperty("text").GetString())) Fail(n);
                    break;
            }
        }
        if (i != sliders.Length || j != toggles.Length || k != inputs.Length)
            throw new InvalidDataException("Unexpected controls in the export.");
        Console.WriteLine($"PASS {Path.GetFileName(fixture)} {frame.Width}x{frame.Height}, {i} sliders, {j} toggles, {k} inputs");
    }

    // Buttons can put text in a control template outside the logical tree.
#if WINDOWS
    static IEnumerable<ViewElement> Rendered(DependencyObject parent)
    {
        if (parent is ViewElement item) yield return item;
        for (int i = 0; i < VisualTreeHelper.GetChildrenCount(parent); i++)
            foreach (var child in Rendered(VisualTreeHelper.GetChild(parent, i)))
                yield return child;
    }
#else
    static IEnumerable<ViewElement> Rendered(ViewElement element) => element.GetVisualDescendants().OfType<ViewElement>();
#endif

    static Rect Bounds(ViewElement element, Canvas frame)
    {
#if WINDOWS
        return element.TransformToAncestor(frame).TransformBounds(new Rect(element.RenderSize));
#else
        var position = element.TranslatePoint(new Point(), frame) ?? throw new InvalidDataException("Detached control.");
        return new Rect(position, element.Bounds.Size);
#endif
    }

    static void CheckThumb(Canvas frame, Slider slider, JsonElement node)
    {
        var thumb = Rendered(slider).OfType<Thumb>().Single();
        var bounds = Bounds(thumb, frame);
        var x = node.GetProperty("x").GetDouble();
        var y = node.GetProperty("y").GetDouble();
        var trackTop = y + node.GetProperty("h").GetDouble() - 22;
        if (bounds.Width <= 0 || bounds.Height <= 0 ||
            bounds.Left < x - 1 || bounds.Top < trackTop - 1 ||
            bounds.Right > x + node.GetProperty("w").GetDouble() + 1 ||
            bounds.Bottom > y + node.GetProperty("h").GetDouble() + 1)
            throw new InvalidDataException($"Slider thumb outside the control: {node.GetProperty("id")}");
    }

    static bool Displayed(TextBlock label)
    {
#if WINDOWS
        return label.Visibility == Visibility.Visible && label.ActualWidth > 0;
#else
        return label.IsVisible && label.Bounds.Width > 0;
#endif
    }

    static void CheckLabel(Canvas frame, TextBlock[] labels, JsonElement node, string type, ToggleButton? toggle)
    {
        var text = node.GetProperty("text").GetString();
        if (type == "button")
        {
            if (string.IsNullOrEmpty(text)) text = node.GetProperty("name").GetString();
            var alternate = node.GetProperty("altText").GetString();
            if (node.GetProperty("on").GetBoolean() && !string.IsNullOrEmpty(alternate)) text = alternate;
        }
        if (string.IsNullOrEmpty(text)) return;
        var x = node.GetProperty("x").GetDouble();
        var y = node.GetProperty("y").GetDouble();
        var bottom = y + node.GetProperty("h").GetDouble();
        var right = x + node.GetProperty("w").GetDouble();
        if (toggle != null) right = Bounds(toggle, frame).Left;
        if (type == "slider")
        {
            var percent = labels.FirstOrDefault(t => t.Text == "%" && t.Parent is StackPanel && Bounds(t, frame).Top >= y &&
                Bounds(t, frame).Bottom <= bottom && Bounds(t, frame).Left >= x && Bounds(t, frame).Right <= right + 1);
            if (percent?.Parent is not StackPanel values) Fail(node);
            else right = Bounds(values, frame).Left;
        }
        // One pixel allows for device rounding at the edges.
        foreach (var label in labels.Where(t => t.Text == text && Displayed(t)))
        {
            var box = Bounds(label, frame);
            if (box.Height <= 0 || box.Left < x - 1 || box.Right > right + 1 ||
                box.Top < y - 1 || box.Bottom > bottom + 1 || label.TextWrapping.ToString() != "NoWrap") continue;
            var parent = label.Parent as Grid ?? (label.Parent as Viewbox)?.Parent as Grid;
            if (type == "button" && parent?.Children.OfType<TextBlock>().Count(Displayed) != 1) continue;
            if (node.GetProperty("icon").GetString() != "none")
            {
                var icon = parent?.Children.OfType<ViewElement>().FirstOrDefault(c => c is Viewbox or Ellipse);
                if (icon == null) continue;
                var mark = Bounds(icon, frame);
                if (mark.Width <= 0 || mark.Height <= 0 || mark.Left < x - 1 || mark.Right > box.Left + 1 ||
                    mark.Top < y - 1 || mark.Bottom > bottom + 1) continue;
            }
            return;
        }
        throw new InvalidDataException($"Text outside the available area: {node.GetProperty("id")}");
    }

    static void Fail(JsonElement node) =>
        throw new InvalidDataException($"Control did not match the design: {node.GetProperty("id")}");

    static IEnumerable<object> Walk(object node)
    {
        yield return node;
#if WINDOWS
        if (node is DependencyObject parent)
            foreach (var child in LogicalTreeHelper.GetChildren(parent))
#else
        if (node is ILogical parent)
            foreach (var child in parent.LogicalChildren)
#endif
                foreach (var nested in Walk(child))
                    yield return nested;
    }
}
