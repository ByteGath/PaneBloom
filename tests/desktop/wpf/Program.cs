using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class Program
{
    // A fixture folder supplied by the repository's test runner, never user XAML.
    [STAThread]
    static void Main(string[] args)
    {
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        foreach (string fixture in Directory.GetFiles(args.Single(), "*.json").Order())
        {
            string path = Path.ChangeExtension(fixture, ".xaml");
            var view = (Viewbox)XamlReader.Parse(Probe.ReadXml(path));
            var frame = (Canvas)view.Child;
            var size = new Size(frame.Width, frame.Height);
            view.Measure(size);
            view.Arrange(new Rect(size));
            view.UpdateLayout();

            var image = new RenderTargetBitmap((int)frame.Width, (int)frame.Height, 96, 96, PixelFormats.Pbgra32);
            image.Render(view);
            var encoder = new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(image));
            using (var file = File.Create(Path.ChangeExtension(path, ".wpf.png"))) encoder.Save(file);
            Probe.Verify(view, fixture);
        }
        app.Shutdown();
    }
}
