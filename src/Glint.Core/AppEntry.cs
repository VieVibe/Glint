namespace Glint.Core;

public sealed record AppEntry(string Id, string Name, string LaunchPath, string Source,
    string IconPath = "", string Keywords = "");

public sealed record UsageInfo(int Count, DateTimeOffset LastUsed);

public sealed class UserSettings
{
    public const int DefaultTransparency = 46;
    public const int MaxTransparency = 75;
    public int GlassTransparency { get; set; } = DefaultTransparency;
    public const int DefaultBlur = 72;
    public int BlurStrength { get; set; } = DefaultBlur;
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public bool? StrongBlur { get; set; }
    public string Hotkey { get; set; } = "Alt+Space";
    public bool SpacePreviewEnabled { get; set; } = true;
    public List<string> PortableApps { get; set; } = [];
    public Dictionary<string, UsageInfo> Usage { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> PinnedApps { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, string[]> Aliases { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}
