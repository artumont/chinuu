use std::path::Path;

use uuid::Uuid;

use crate::fileio::types::UUID_NAMESPACE;

pub(crate) fn generate_path_id(path: impl AsRef<Path>) -> String {
    let path = path.as_ref();
    Uuid::new_v5(&UUID_NAMESPACE, path.as_os_str().as_encoded_bytes()).to_string()
}
