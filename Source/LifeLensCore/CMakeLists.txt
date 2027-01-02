cmake_minimum_required(VERSION 3.16)
project(LifeLensCore LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

enable_testing()

add_library(lifelens_core STATIC
    src/Simulation.cpp
    src/ResidentMind.cpp
    src/CognitiveCausalJournal.cpp
    src/ResidentProductionPlan.cpp
    src/ContextActionRuntime.cpp
    src/CivilizationKnowledgeTransmission.cpp
    src/SocietyEconomy.cpp
    src/SimulationSnapshot.cpp
    src/SimulationSnapshotCodec.cpp
    src/WebClientBridge.cpp
)

target_include_directories(lifelens_core PUBLIC include)

# Checkpoints validate regenerated natural baselines bit-for-bit. Native CPUs
# with FMA must use the same separate multiply/add rounding as WebAssembly.
# PUBLIC also covers the inline generation/learning code used by consumers.
if(MSVC)
    target_compile_options(lifelens_core PUBLIC /fp:strict)
elseif(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
    target_compile_options(lifelens_core PUBLIC -ffp-contract=off)
endif()

add_executable(ll_harness harness/main.cpp)
target_link_libraries(ll_harness PRIVATE lifelens_core)

add_executable(ll_production_audit harness/production_audit.cpp)
target_link_libraries(ll_production_audit PRIVATE lifelens_core)

add_executable(ll_invention_audit harness/invention_audit.cpp)
target_link_libraries(ll_invention_audit PRIVATE lifelens_core)

add_executable(ll_balance_audit harness/balance_audit.cpp)
target_link_libraries(ll_balance_audit PRIVATE lifelens_core)

# COG-AUDIT B1: command-line read-only Core checkpoint metrics.
add_executable(ll_autonomy_audit harness/autonomy_audit.cpp)
target_link_libraries(ll_autonomy_audit PRIVATE lifelens_core)

# Controlled same-seed baseline vs deterministic proxy, not a hosted model.
add_executable(ll_resident_ai_paired_audit harness/resident_ai_paired_audit.cpp)
target_link_libraries(ll_resident_ai_paired_audit PRIVATE lifelens_core)

# Keep assertions active for test executables in every configuration. Release
# normally defines NDEBUG and would remove both checks and setup side effects.
function(lifelens_add_test name)
    add_executable(${name} tests/${name}.cpp)
    target_link_libraries(${name} PRIVATE lifelens_core)
    if(MSVC)
        target_compile_options(${name} PRIVATE /UNDEBUG)
    else()
        target_compile_options(${name} PRIVATE -UNDEBUG)
    endif()
    add_test(NAME ${name} COMMAND ${name})
endfunction()

lifelens_add_test(test_assertions_enabled)

lifelens_add_test(test_needs)

lifelens_add_test(test_daily_physiology_budget)

lifelens_add_test(test_utility)

lifelens_add_test(test_action_commitment)

lifelens_add_test(test_determinism)
lifelens_add_test(test_core_baseline_freeze)

lifelens_add_test(test_simulation_calendar)

lifelens_add_test(test_simulation_climate)

lifelens_add_test(test_environmental_consequences)

lifelens_add_test(test_relationship)

lifelens_add_test(test_emotion)

lifelens_add_test(test_emotion_runtime)

lifelens_add_test(test_memory)
lifelens_add_test(test_resident_mind)
lifelens_add_test(test_memory_attribution)

lifelens_add_test(test_belief)

lifelens_add_test(test_social_cognition)
lifelens_add_test(test_cognitive_agent_contract)
lifelens_add_test(test_resident_local_perception)
lifelens_add_test(test_resident_local_resource_memory)
lifelens_add_test(test_resident_known_resource_memory)
lifelens_add_test(test_resident_gather_assessment)
lifelens_add_test(test_al1_natural_failure_memory_ablation)
lifelens_add_test(test_cognitive_context_allocation)
lifelens_add_test(test_cognitive_decision_journal)
lifelens_add_test(test_cognitive_causal_journal)
lifelens_add_test(test_cognitive_request_receipts)
lifelens_add_test(test_dependent_escort_continuation)
lifelens_add_test(test_autonomous_goal_contract)
lifelens_add_test(test_autonomous_goal_composer)
lifelens_add_test(test_autonomous_affordance_planner)
lifelens_add_test(test_autonomous_social_goal_routing)
lifelens_add_test(test_autonomous_social_outcome_learning)
lifelens_add_test(test_autonomous_goal_action_attribution)
lifelens_add_test(test_autonomous_goal_truth_delta)
lifelens_add_test(test_autonomous_experiment_planner)
lifelens_add_test(test_autonomous_experiment_continuation)
lifelens_add_test(test_autonomous_two_step_real_gather)
lifelens_add_test(test_action_experience_learning)
lifelens_add_test(test_core_context_experience_learning)
lifelens_add_test(test_water_source_experience)
lifelens_add_test(test_autonomy_audit)
lifelens_add_test(test_cognitive_web_bridge)
lifelens_add_test(test_live_resident_ai)
lifelens_add_test(test_resident_ai_existing_affordance)
lifelens_add_test(test_resident_ai_tool_prerequisite_chain)
lifelens_add_test(test_resident_unified_agency)
lifelens_add_test(test_al2_production_gather_craft)
lifelens_add_test(test_al2_survival_cognition_resume)
lifelens_add_test(test_resident_production_plan)
lifelens_add_test(test_production_available_recipe_input)
lifelens_add_test(test_al2_live_source_failure_recovery)
lifelens_add_test(test_resident_sensed_resource_agency)
lifelens_add_test(test_al1_production_closed_loop)
lifelens_add_test(test_al1_causal_counterfactual)
lifelens_add_test(test_al1_unmodified_replan_observability)
lifelens_add_test(test_al1_immediate_core_route_recovery)
lifelens_add_test(test_al1_natural_success_memory_ablation)
lifelens_add_test(test_al1_natural_goal_causality)
lifelens_add_test(test_cross_layer_causal_chain)
lifelens_add_test(test_resident_gather_goal_snapshot)
lifelens_add_test(test_resident_gather_goal_failure)
lifelens_add_test(test_al1_natural_learning_opportunity_audit)
lifelens_add_test(test_resident_sensed_predator_curiosity)
lifelens_add_test(test_resident_resource_outcome_preference)
lifelens_add_test(test_resident_cognitive_opportunities)
lifelens_add_test(test_resident_ai_completed_plan_guard)
lifelens_add_test(test_resident_ai_retry_adaptation)
lifelens_add_test(test_resident_ai_firsthand_source_loss)
lifelens_add_test(test_resident_ai_latest_direct_experience)
lifelens_add_test(test_resident_ai_predator_memory_context)
lifelens_add_test(test_resident_ai_care_gift_memory)
lifelens_add_test(test_resident_ai_civilization_outcome_learning)
lifelens_add_test(test_resident_ai_failure_cause)
lifelens_add_test(test_resident_ai_paired_causal_audit)

lifelens_add_test(test_social_utility)

lifelens_add_test(test_decision_execution)

lifelens_add_test(test_simulation_social_loop)

lifelens_add_test(test_social_communication_read_model)

lifelens_add_test(test_observer_read_model)

lifelens_add_test(test_romance)

lifelens_add_test(test_household)

lifelens_add_test(test_marriage)

lifelens_add_test(test_pregnancy)

lifelens_add_test(test_birth_genetics)

lifelens_add_test(test_lifecycle_growth)

lifelens_add_test(test_parenting)
lifelens_add_test(test_parenting_opportunity_windows)

lifelens_add_test(test_genealogy)

lifelens_add_test(test_aging)

lifelens_add_test(test_death)

lifelens_add_test(test_life_history)

lifelens_add_test(test_life_history_wiring)

lifelens_add_test(test_generation_continuity)

lifelens_add_test(test_observer_read_model_v2)

lifelens_add_test(test_simulation_family_state)

lifelens_add_test(test_production_new_game)
lifelens_add_test(test_founder_parity)
lifelens_add_test(test_founder_random_determinism)

lifelens_add_test(test_autonomous_family_progression)
lifelens_add_test(test_family_planning_choice)
lifelens_add_test(test_postpartum_recovery)

lifelens_add_test(test_lifecycle_runtime_correctness)

lifelens_add_test(test_context_action_completion)

lifelens_add_test(test_context_action_competing_parenting)
lifelens_add_test(test_dependent_care_priority)
lifelens_add_test(test_dependent_intake_risk)
lifelens_add_test(test_dependent_deprivation_mortality)

lifelens_add_test(test_core_save_load)

lifelens_add_test(test_snapshot_codec)

lifelens_add_test(test_witness_rumor)

lifelens_add_test(test_civilization_foundation)

lifelens_add_test(test_civilization_persistence)

lifelens_add_test(test_civilization_spatial_targets)

lifelens_add_test(test_traits_preferences)

lifelens_add_test(test_autonomous_civilization_loop)

lifelens_add_test(test_civilization_knowledge_transmission)
lifelens_add_test(test_knowledge_teaching_budget)

lifelens_add_test(test_civilization_knowledge_spatial_authority)

lifelens_add_test(test_civilization_observer_read_model)

lifelens_add_test(test_facility_authority)

lifelens_add_test(test_settlement_autonomy)
lifelens_add_test(test_settlement_capacity)

lifelens_add_test(test_settlement_facility_effects)
lifelens_add_test(test_sleep_environment)
lifelens_add_test(test_sleep_saturation_recovery)
lifelens_add_test(test_civilization_era)

lifelens_add_test(test_primitive_storage_progression)

lifelens_add_test(test_tool_effectiveness)
lifelens_add_test(test_emergent_artifacts)
lifelens_add_test(test_practiced_refinement)
lifelens_add_test(test_practiced_work_demand)
lifelens_add_test(test_artifact_apprenticeship)
lifelens_add_test(test_record_inheritance)
lifelens_add_test(test_family_record_production)
lifelens_add_test(test_artifact_production_replay)
lifelens_add_test(test_presentation_experiment)

lifelens_add_test(test_primitive_fire_progression)

lifelens_add_test(test_primitive_furnace_smelting)

lifelens_add_test(test_natural_physical_obstacles)

lifelens_add_test(test_environmental_residue)

lifelens_add_test(test_external_physical_execution)

lifelens_add_test(test_headless_locomotion)

lifelens_add_test(test_environmental_exposure)

lifelens_add_test(test_sanitation_problem_recognition)

lifelens_add_test(test_primitive_sanitation_progression)
lifelens_add_test(test_population_health)


lifelens_add_test(test_designated_sanitation_affordance)

lifelens_add_test(test_primitive_latrine_progression)

lifelens_add_test(test_world_hierarchy)
lifelens_add_test(test_earth_surface_coordinates)
lifelens_add_test(test_earth_region_scenario)
lifelens_add_test(test_earth_scenario_persistence)
lifelens_add_test(test_earth_natural_land_mask)
lifelens_add_test(test_earth_solar_observation)
lifelens_add_test(test_wildlife_ecology)
lifelens_add_test(test_wildlife_land_water_admission)
lifelens_add_test(test_wildlife_subsistence)
lifelens_add_test(test_wildlife_world_observation)
lifelens_add_test(test_wildlife_human_proximity)
lifelens_add_test(test_resident_predator_avoidance)
lifelens_add_test(test_predator_contact_injury)
lifelens_add_test(test_injury_recovery_needs)
lifelens_add_test(test_injured_social_provision_care)
lifelens_add_test(test_wildlife_population_codec)
lifelens_add_test(test_web_earth_scenario_handoff)

lifelens_add_test(test_world_genesis_wg1)

lifelens_add_test(test_world_genesis_wg2)

lifelens_add_test(test_continuous_terrain)

lifelens_add_test(test_continuous_hydrology)

lifelens_add_test(test_continuous_ecology)

lifelens_add_test(test_world_generation_milestone_a)

lifelens_add_test(test_world_generation_sanitation_reference)

lifelens_add_test(test_hydrology_foundation)

lifelens_add_test(test_web_client_bridge)
lifelens_add_test(test_human_trace_read_model)

lifelens_add_test(test_early_survival)
lifelens_add_test(test_survival_reachability)

lifelens_add_test(test_durable_water_storage)

lifelens_add_test(test_water_transport_bootstrap)

lifelens_add_test(test_cultivation_progression)
lifelens_add_test(test_civilization_transformation)
lifelens_add_test(test_civilization_innovation_pressure)
lifelens_add_test(test_civilization_technology_graph)
lifelens_add_test(test_civilization_rediscovery_adoption)
lifelens_add_test(test_society_economy)
lifelens_add_test(test_society_associations)
lifelens_add_test(test_society_coordination_records)
lifelens_add_test(test_migration_pressure)
lifelens_add_test(test_multiple_settlements)
lifelens_add_test(test_intersettlement_trade)
lifelens_add_test(test_household_migration_decline)
lifelens_add_test(test_settlement_knowledge_specialization)
lifelens_add_test(test_settlement_production_specialization)
lifelens_add_test(test_settlement_group_relations)


# Browser client: compile the same LifeLensCore into WebAssembly. The generated
# .js/.wasm files are build artifacts and are never committed as source truth.
if(EMSCRIPTEN)
    add_executable(lifelens_web_core wasm/LifeLensWebBindings.cpp)
    target_link_libraries(lifelens_web_core PRIVATE lifelens_core)
    set_target_properties(lifelens_web_core PROPERTIES
        OUTPUT_NAME "lifelens_core"
        SUFFIX ".js"
        RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/web"
    )
    target_link_options(lifelens_web_core PRIVATE
        "--bind"
        "-sMODULARIZE=1"
        "-sEXPORT_ES6=1"
        "-sEXPORT_NAME=createLifeLensCoreModule"
        "-sALLOW_MEMORY_GROWTH=1"
        "-sENVIRONMENT=web"
        "-sFILESYSTEM=0"
        # The observer supplies verified bytes. Recent Emscripten versions
        # no longer include wasmBinary in the default incoming Module API.
        "-sINCOMING_MODULE_JS_API=['wasmBinary','locateFile','instantiateWasm','onRuntimeInitialized','print','printErr','onAbort']"
    )
endif()



lifelens_add_test(test_natural_ecology_lifecycle)

add_executable(ll_ecology_fixture harness/ecology_fixture.cpp)
target_link_libraries(ll_ecology_fixture PRIVATE lifelens_core)

lifelens_add_test(test_resource_replan)
lifelens_add_test(test_gather_prospect_codec)
lifelens_add_test(test_gather_prospect_geometry)
lifelens_add_test(test_native_gather_prospect_full_goal)
