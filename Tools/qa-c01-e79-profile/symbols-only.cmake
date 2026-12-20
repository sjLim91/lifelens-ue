# Validation-only: inherit original product target compile and link contract.
function(lifelens_write_external_symbol_map)
    if(NOT TARGET lifelens_web_core)
        message(FATAL_ERROR "Missing exact LifeLens e79 WASM target")
    endif()
    target_link_options(lifelens_web_core PRIVATE --emit-symbol-map)
endfunction()
cmake_language(DEFER CALL lifelens_write_external_symbol_map)
