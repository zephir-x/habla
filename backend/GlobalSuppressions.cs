using System.Diagnostics.CodeAnalysis;

// EF Core auto-generates migration class names with leading underscores (e.g. _20261215123002_InitialCreate).
[assembly: SuppressMessage(
    "Naming",
    "CA1707:Identifiers should not contain underscores",
    Justification = "EF Core generated migration identifiers include leading underscores.",
    Scope = "namespaceanddescendants",
    Target = "~N:Habla.Api.Data.Migrations")]
