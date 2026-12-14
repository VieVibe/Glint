using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Glint.Core;
using Microsoft.Win32;

namespace Glint.App;

// Only the visible window's footprint is sampled. No frames are stored on disk.
// A window-local blur keeps text and icons sharp while its radius changes.
internal sealed class Glass : IDisposable
{
    private readonly IntPtr handle;
    private readonly Image image;
    private readonly Border tint;
    private readonly UserSettings settings;
    private readonly BlurEffect blur = new() { RenderingBias = RenderingBias.Performance };
    private readonly DispatcherTimer timer = new(DispatcherPriority.Background) { Interval = TimeSpan.FromMilliseconds(125) };
    // One control per app UI thread. Recreating a magnifier on every hotkey press
    // retains native resources even after its window has been destroyed.
    private static readonly FrameCallback Callback = Receive;
    private static IntPtr host, magnifier;
    private static Glass? receiver;
    private bool active, animating;
    private static bool initialized;
    private WriteableBitmap? frame;
    private static int width, height, viewers;

    internal Glass(Window window, IntPtr handle, Image image, Border tint, UserSettings settings)
    {
        this.handle = handle;
        this.image = image;
        this.tint = tint;
        this.settings = settings;
        timer.Tick += (_, _) => Refresh();
        window.IsVisibleChanged += (_, _) =>
        {
            if (window.IsVisible) Start();
            else Dispose();
        };
        window.Closed += (_, _) => Dispose();
        image.Effect = blur;
        Update();
    }

    internal bool Available => active;

    internal void Update()
    {
        blur.Radius = settings.BlurStrength * .72;
        var alpha = (byte)Math.Round(255 * (1 - settings.GlassTransparency / 100d));
        tint.Background = new SolidColorBrush(Color.FromArgb(alpha, 232, 249, 247));
        if (!Available) return;
        if (settings.GlassTransparency == 0) Pause();
        else if (!timer.IsEnabled)
        {
            viewers++;
            Refresh();
            timer.Start();
        }
    }

    private void Start()
    {
        if (Available || SystemParameters.HighContrast || Registry.GetValue(
            @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
            "EnableTransparency", 1) is 0) return;
        try
        {
            if (!initialized)
            {
                if (!MagInitialize()) return;
                initialized = true;
                image.Dispatcher.ShutdownStarted += (_, _) =>
                {
                    if (host != 0) DestroyWindow(host);
                    host = magnifier = 0;
                    MagUninitialize();
                    initialized = false;
                };
                const int layeredTool = 0x080800A0, popup = unchecked((int)0x80000000);
                host = CreateWindowEx(layeredTool, "Static", "", popup, 0, 0, 1, 1, 0, 0, 0, 0);
                if (host == 0 || !SetLayeredWindowAttributes(host, 0, 0, 2)) return;
                magnifier = CreateWindowEx(0, "Magnifier", "", 0x50000000, 0, 0, 1, 1, host, 0, 0, 0);
                if (magnifier != 0 && !MagSetImageScalingCallback(magnifier, Callback)) magnifier = 0;
            }
            if (magnifier == 0) return;
            active = true;
            Update();
        }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException)
        {
            Dispose();
        }
    }

    internal void SetAnimating(bool value) => animating = value;

    private void Refresh()
    {
        if (animating || !Available || !GetWindowRect(handle, out var rect) || IsIconic(handle)) return;
        if (GetForegroundWindow() == IntPtr.Zero)
        {
            image.Source = frame = null;
            return;
        }
        int w = rect.Right - rect.Left, h = rect.Bottom - rect.Top;
        if (w <= 0 || h <= 0 || (long)w * h > 12000000) return;
        if (width != w || height != h)
        {
            width = w;
            height = h;
            SetWindowPos(host, 0, 0, 0, w, h, 0x0054);
            SetWindowPos(magnifier, 0, 0, 0, w, h, 0x0014);
        }
        if (!MagSetWindowFilterList(magnifier, 0, 1, [handle])) return;
        receiver = this;
        try { MagSetWindowSource(magnifier, rect); }
        finally { receiver = null; }
    }

    private static bool Receive(IntPtr control, IntPtr pixels, Header input, IntPtr output, Header destination,
        NativeRect source, NativeRect target, IntPtr dirty)
    {
        if (receiver is not { } owner || !owner.image.Dispatcher.CheckAccess() || pixels == 0 ||
            input.Width != width || input.Height != height || input.Stride < width * 4 ||
            (long)input.Stride * height > (long)input.Size - input.Offset) return false;
        try { owner.CopyFrame(pixels, input); }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or ExternalException)
        {
            // A native callback must not propagate managed failures into Windows.
            owner.image.Source = owner.frame = null;
        }
        return false;
    }

    private void CopyFrame(IntPtr pixels, Header input)
    {
        if (frame?.PixelWidth != width || frame.PixelHeight != height)
            frame = new WriteableBitmap(width, height, 96, 96, PixelFormats.Bgr32, null);
        frame.WritePixels(new Int32Rect(0, 0, width, height), pixels + input.Offset,
            input.Stride * height, input.Stride);
        if (image.Source != frame) image.Source = frame;
    }

    private void Pause()
    {
        if (!timer.IsEnabled) return;
        timer.Stop();
        image.Source = frame = null;
        if (--viewers == 0 && host != 0)
        {
            SetWindowPos(host, 0, 0, 0, 1, 1, 0x0094); // SWP_HIDEWINDOW
            width = height = 0;
        }
    }

    public void Dispose()
    {
        Pause();
        active = false;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct NativeRect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Header { public int Width, Height; public Guid Format; public int Stride, Offset; public nuint Size; }
    private delegate bool FrameCallback(IntPtr control, IntPtr pixels, Header input, IntPtr output,
        Header destination, NativeRect source, NativeRect target, IntPtr dirty);
    [DllImport("Magnification.dll")] private static extern bool MagInitialize();
    [DllImport("Magnification.dll")] private static extern bool MagUninitialize();
    [DllImport("Magnification.dll")] private static extern bool MagSetWindowFilterList(IntPtr h, int mode, int count, IntPtr[] excluded);
    [DllImport("Magnification.dll")] private static extern bool MagSetImageScalingCallback(IntPtr h, FrameCallback callback);
    [DllImport("Magnification.dll")] private static extern bool MagSetWindowSource(IntPtr h, NativeRect source);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr CreateWindowEx(int ex, string cls, string title, int style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr data);
    [DllImport("user32.dll")] private static extern bool SetLayeredWindowAttributes(IntPtr h, int color, byte alpha, int flags);
    [DllImport("user32.dll")] private static extern bool DestroyWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h, out NativeRect rect);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int width, int height, int flags);
}
