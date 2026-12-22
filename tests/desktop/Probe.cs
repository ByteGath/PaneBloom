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
#else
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
        int i = 0, j = 0, k = 0;
        foreach (var n in nodes)
        {
            var type = n.GetProperty("type").GetString();
            switch (type)
            {
                case "slider":
                    var s = sliders[i++];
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
                    if ((t.Text ?? "") != value) Fail(n);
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
