using Avalonia;
using Avalonia.Controls;
using Avalonia.Headless;
using Avalonia.Markup.Xaml;
using Avalonia.Media.Imaging;
using Avalonia.Themes.Fluent;
using Avalonia.Threading;

internal sealed class HostApp : Application
{
    public override void Initialize() => Styles.Add(new FluentTheme());
}

internal static class Program
{
    static void Main(string[] args)
    {
        AppBuilder.Configure<HostApp>().UseSkia()
            .UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
            .SetupWithoutStarting();
        foreach (string fixture in Directory.GetFiles(args.Single(), "*.json").Order())
        {
            string path = Path.ChangeExtension(fixture, ".axaml");
            var view = (Viewbox)AvaloniaRuntimeXamlLoader.Load(Probe.ReadXml(path));
            var frame = (Canvas)view.Child!;
            var window = new Window { Width = frame.Width, Height = frame.Height, Content = view };
            try
            {
                window.Show();
                var size = new Size(frame.Width, frame.Height);
                view.Measure(size);
                view.Arrange(new Rect(size));
                window.UpdateLayout();
                Dispatcher.UIThread.RunJobs();
                using var image = new RenderTargetBitmap(new PixelSize((int)size.Width, (int)size.Height));
                image.Render(view);
                using (var file = File.Create(Path.ChangeExtension(path, ".avalonia.png")))
                    image.Save(file, new PngBitmapEncoderOptions());
                Probe.Verify(view, fixture);
            }
            finally { window.Close(); }
        }
    }
}
