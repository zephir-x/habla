using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Habla.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261215123002_InitialCreate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "DailyUsageCounters",
            columns: table => new
            {
                DateUtc = table.Column<string>(type: "TEXT", maxLength: 10, nullable: false),
                SandboxTtsChars = table.Column<int>(type: "INTEGER", nullable: false),
                OwnerTtsChars = table.Column<int>(type: "INTEGER", nullable: false),
                GeminiCallsCount = table.Column<int>(type: "INTEGER", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_DailyUsageCounters", x => x.DateUtc);
            });

        migrationBuilder.CreateTable(
            name: "LearnerProfile",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false),
                MaxLevel = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false),
                AllowedGrammarJson = table.Column<string>(type: "TEXT", maxLength: 32768, nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_LearnerProfile", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SandboxIpDailyUsages",
            columns: table => new
            {
                DateUtc = table.Column<string>(type: "TEXT", maxLength: 10, nullable: false),
                ClientIp = table.Column<string>(type: "TEXT", maxLength: 64, nullable: false),
                TurnsUsed = table.Column<int>(type: "INTEGER", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SandboxIpDailyUsages", x => new { x.DateUtc, x.ClientIp });
            });

        migrationBuilder.CreateTable(
            name: "Topics",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                SourceName = table.Column<string>(type: "TEXT", maxLength: 256, nullable: false),
                Level = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false),
                Title = table.Column<string>(type: "TEXT", maxLength: 256, nullable: false),
                GrammarFocusJson = table.Column<string>(type: "TEXT", maxLength: 16384, nullable: false),
                VocabularyJson = table.Column<string>(type: "TEXT", maxLength: 65536, nullable: false),
                IsDemoSeed = table.Column<bool>(type: "INTEGER", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Topics", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "WeakSpots",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                Category = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                UserMistake = table.Column<string>(type: "TEXT", maxLength: 512, nullable: false),
                CorrectForm = table.Column<string>(type: "TEXT", maxLength: 512, nullable: false),
                ShortRulePl = table.Column<string>(type: "TEXT", maxLength: 1024, nullable: false),
                ErrorCount = table.Column<int>(type: "INTEGER", nullable: false),
                CorrectStreak = table.Column<int>(type: "INTEGER", nullable: false),
                Mastered = table.Column<bool>(type: "INTEGER", nullable: false),
                LastSeenAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WeakSpots", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Sessions",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "TEXT", nullable: false),
                Mode = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                TopicId = table.Column<int>(type: "INTEGER", nullable: false),
                ScenarioJson = table.Column<string>(type: "TEXT", maxLength: 32768, nullable: false),
                Status = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                SummaryJson = table.Column<string>(type: "TEXT", maxLength: 32768, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Sessions", x => x.Id);
                table.ForeignKey(
                    name: "FK_Sessions_Topics_TopicId",
                    column: x => x.TopicId,
                    principalTable: "Topics",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Messages",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                SessionId = table.Column<Guid>(type: "TEXT", nullable: false),
                Role = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                Transcript = table.Column<string>(type: "TEXT", maxLength: 8192, nullable: false),
                AuditJson = table.Column<string>(type: "TEXT", maxLength: 16384, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Messages", x => x.Id);
                table.ForeignKey(
                    name: "FK_Messages_Sessions_SessionId",
                    column: x => x.SessionId,
                    principalTable: "Sessions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Messages_SessionId",
            table: "Messages",
            column: "SessionId");

        migrationBuilder.CreateIndex(
            name: "IX_Sessions_TopicId",
            table: "Sessions",
            column: "TopicId");

        migrationBuilder.CreateIndex(
            name: "IX_Topics_IsDemoSeed",
            table: "Topics",
            column: "IsDemoSeed");

        migrationBuilder.CreateIndex(
            name: "IX_WeakSpots_Mastered",
            table: "WeakSpots",
            column: "Mastered");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "DailyUsageCounters");

        migrationBuilder.DropTable(
            name: "LearnerProfile");

        migrationBuilder.DropTable(
            name: "Messages");

        migrationBuilder.DropTable(
            name: "SandboxIpDailyUsages");

        migrationBuilder.DropTable(
            name: "WeakSpots");

        migrationBuilder.DropTable(
            name: "Sessions");

        migrationBuilder.DropTable(
            name: "Topics");
    }
}
