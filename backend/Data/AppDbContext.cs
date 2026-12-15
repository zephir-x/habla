using Habla.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Data;

// EF Core SQLite database context mapping domain and operational quota tables.
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Topic> Topics => Set<Topic>();
    public DbSet<LearnerProfile> LearnerProfiles => Set<LearnerProfile>();
    public DbSet<Session> Sessions => Set<Session>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<WeakSpot> WeakSpots => Set<WeakSpot>();
    public DbSet<DailyUsageCounter> DailyUsageCounters => Set<DailyUsageCounter>();
    public DbSet<SandboxIpDailyUsage> SandboxIpDailyUsages => Set<SandboxIpDailyUsage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Topic>(entity =>
        {
            entity.ToTable("Topics");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.SourceName).IsRequired().HasMaxLength(256);
            entity.Property(e => e.Level).IsRequired().HasMaxLength(16);
            entity.Property(e => e.Title).IsRequired().HasMaxLength(256);
            entity.Property(e => e.GrammarFocusJson).IsRequired().HasMaxLength(16384);
            entity.Property(e => e.VocabularyJson).IsRequired().HasMaxLength(65536);
            entity.HasIndex(e => e.IsDemoSeed);
        });

        modelBuilder.Entity<LearnerProfile>(entity =>
        {
            entity.ToTable("LearnerProfile");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).ValueGeneratedNever();
            entity.Property(e => e.MaxLevel).IsRequired().HasMaxLength(16);
            entity.Property(e => e.AllowedGrammarJson).IsRequired().HasMaxLength(32768);
        });

        modelBuilder.Entity<Session>(entity =>
        {
            entity.ToTable("Sessions");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Mode).IsRequired().HasMaxLength(32);
            entity.Property(e => e.ScenarioJson).IsRequired().HasMaxLength(32768);
            entity.Property(e => e.Status).IsRequired().HasMaxLength(32);
            entity.Property(e => e.SummaryJson).HasMaxLength(32768);
            entity.HasOne(e => e.Topic)
                .WithMany(t => t.Sessions)
                .HasForeignKey(e => e.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Message>(entity =>
        {
            entity.ToTable("Messages");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Role).IsRequired().HasMaxLength(32);
            entity.Property(e => e.Transcript).IsRequired().HasMaxLength(8192);
            entity.Property(e => e.AuditJson).HasMaxLength(16384);
            entity.HasOne(e => e.Session)
                .WithMany(s => s.Messages)
                .HasForeignKey(e => e.SessionId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.SessionId);
        });

        modelBuilder.Entity<WeakSpot>(entity =>
        {
            entity.ToTable("WeakSpots");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Category).IsRequired().HasMaxLength(32);
            entity.Property(e => e.UserMistake).IsRequired().HasMaxLength(512);
            entity.Property(e => e.CorrectForm).IsRequired().HasMaxLength(512);
            entity.Property(e => e.ShortRulePl).IsRequired().HasMaxLength(1024);
            entity.HasIndex(e => e.Mastered);
        });

        modelBuilder.Entity<DailyUsageCounter>(entity =>
        {
            entity.ToTable("DailyUsageCounters");
            entity.HasKey(e => e.DateUtc);
            entity.Property(e => e.DateUtc).HasMaxLength(10);
        });

        modelBuilder.Entity<SandboxIpDailyUsage>(entity =>
        {
            entity.ToTable("SandboxIpDailyUsages");
            entity.HasKey(e => new { e.DateUtc, e.ClientIp });
            entity.Property(e => e.DateUtc).HasMaxLength(10);
            entity.Property(e => e.ClientIp).HasMaxLength(64);
        });
    }
}
