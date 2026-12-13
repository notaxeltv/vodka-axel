//! `libHttpClient.GDK.dll`: Xbox GDK HTTP stack entry points.
//!
//! Titles call `HCInitialize` / `HCCleanup` early. Stub both with `S_OK` so
//! bind hits HLE instead of the unimplemented-import trap. Broader HC*
//! surface stays unimplemented until a title census needs it.
#![allow(non_snake_case)]

use crate::{HleModule, hle_export};

type HRESULT = i32;
const S_OK: HRESULT = 0;

/// GDK HTTP client start; offline stub succeeds so titles proceed.
pub extern "system" fn HCInitialize() -> HRESULT {
    tracing::debug!("HCInitialize: called");
    S_OK
}

/// GDK HTTP client teardown; offline stub succeeds.
pub extern "system" fn HCCleanup() -> HRESULT {
    tracing::debug!("HCCleanup: called");
    S_OK
}

pub(crate) fn module() -> HleModule {
    HleModule {
        name: "httpclient",
        dlls: &["libhttpclient.gdk.dll"],
        exports: vec![hle_export!(HCInitialize), hle_export!(HCCleanup)],
    }
}

#[cfg(test)]
mod tests {
    use larp_loader::{ImportResolver, Provenance};
    use larp_pe::ImportSymbol;

    use crate::HleResolver;
    use crate::registry;

    #[test]
    fn libhttpclient_exports_are_registered() {
        assert!(registry::lookup("libHttpClient.GDK.dll", "HCInitialize").is_some());
        assert!(registry::lookup("libHttpClient.GDK.dll", "HCCleanup").is_some());
        assert!(registry::lookup("libhttpclient.gdk.dll", "HCInitialize").is_some());
    }

    #[test]
    fn libhttpclient_resolves_as_hle() {
        let resolver = HleResolver::default();
        let init = ImportSymbol::Name {
            hint: 0,
            name: "HCInitialize".into(),
        };
        let cleanup = ImportSymbol::Name {
            hint: 0,
            name: "HCCleanup".into(),
        };
        assert_eq!(
            resolver.classify("libHttpClient.GDK.dll", &init),
            Some(Provenance::Hle)
        );
        assert_eq!(
            resolver.classify("libHttpClient.GDK.dll", &cleanup),
            Some(Provenance::Hle)
        );
        assert!(matches!(
            resolver.resolve("libHttpClient.GDK.dll", &init),
            larp_loader::Resolution::Found {
                provenance: Provenance::Hle,
                ..
            }
        ));
    }
}
